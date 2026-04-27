import { useCallback, useRef, useState, type ReactElement } from 'react';
import { WordMemoryGame } from '../WordMemoryGame';
import { useStompShell, type StompEnvelope, type StompShell } from './useStompShell';

export interface WordMemoryShellAdapterProps {
  /** STOMP broker URL. 예: ws://localhost:8080/ws-connect */
  brokerURL: string;
  /** JWT access token (Authorization 헤더에 Bearer로 붙음). */
  accessToken: string;
  /** 방 ID (공통 프레임워크가 발급). */
  roomId: string;
}

/**
 * WordMemory를 공통 Shell(STOMP envelope 패턴)에 연결하는 얇은 어댑터.
 *
 * [흐름]
 *   1. STOMP 연결 → /topic/room/{roomId} + /user/queue/private 구독
 *   2. GAME_LOAD 수신 시 gameType이 WORD_MEMORY면 3.5초 후 WORD_MEMORY_JOIN 송신
 *      (공통 GameService가 GAME_LOAD broadcast 후 3초 뒤 GameHandler.start()를
 *       호출하므로, 그 전에 JOIN을 보내면 BE의 sessions가 비어 무시됨)
 *   3. WORD_MEMORY_START 수신 → words/serverStartAt 추출 → WordMemoryGame 마운트
 *   4. WordMemoryGame.onProgress → WORD_MEMORY_PROGRESS envelope 송신 (200ms throttled)
 *   5. WordMemoryGame.onComplete → WORD_MEMORY_SUBMIT envelope 송신 (correctWords[])
 *   6. WORD_MEMORY_END 수신 → 결과 화면
 */
export function WordMemoryShellAdapter({
  brokerURL,
  accessToken,
  roomId,
}: WordMemoryShellAdapterProps): ReactElement {
  // BE에서 받은 게임 시작 페이로드. 받기 전엔 LoadingView 표시.
  const [startPayload, setStartPayload] = useState<WordMemoryStartPayload | null>(null);
  // 라운드 종료 후 결과 화면 표시.
  const [endResult, setEndResult] = useState<WordMemoryEndPayload | null>(null);

  // shell을 ref로도 보관 — handleMessage 안에서 stale closure 없이 최신 send 사용.
  const shellRef = useRef<StompShell | null>(null);

  const handleMessage = useCallback((envelope: StompEnvelope) => {
    switch (envelope.eventType) {
      case 'GAME_LOAD': {
        // 공통 GameService가 GAME_LOAD broadcast 후 3초 뒤에 GameHandler.start()를 호출.
        // 그 전에 JOIN을 보내면 BE의 sessions가 비어 무시되므로 3.5초 대기 후 송신.
        const p = envelope.payload as { gameType?: string };
        if (p?.gameType !== 'WORD_MEMORY') return;

        setTimeout(() => {
          shellRef.current?.send({ eventType: 'WORD_MEMORY_JOIN', payload: null });
        }, 3500);
        return;
      }
      case 'WORD_MEMORY_START': {
        const p = envelope.payload as WordMemoryStartPayload;
        setStartPayload(p);
        setEndResult(null);
        return;
      }
      case 'WORD_MEMORY_LEADERBOARD':
        // TODO: 사이드바 랭킹 UI 연결 시 여기서 처리.
        return;
      case 'WORD_MEMORY_END': {
        setEndResult(envelope.payload as WordMemoryEndPayload);
        return;
      }
      // 공통 흐름(GAME_START/INTERMEDIATE_RANK/END) 등은 Shell이 다룸 — 무시
      default:
        return;
    }
  }, []);

  const shell = useStompShell({
    brokerURL,
    accessToken,
    roomId,
    onMessage: handleMessage,
  });
  shellRef.current = shell;

  const handleProgress = useCallback(
    (progress: { score: number }) => {
      shell.send({ eventType: 'WORD_MEMORY_PROGRESS', payload: { score: progress.score } });
    },
    [shell],
  );

  const handleComplete = useCallback(
    (result: { score: number; detail: string; correctWords: string[] }) => {
      shell.send({
        eventType: 'WORD_MEMORY_SUBMIT',
        payload: { correctWords: result.correctWords },
      });
    },
    [shell],
  );

  // 라운드 종료 후엔 결과만 띄우고 게임은 언마운트
  if (endResult) {
    return <RoundResultView result={endResult} />;
  }

  // 아직 START 신호 못 받음 → 대기 화면
  if (!startPayload) {
    return <WaitingView connected={shell.connected} />;
  }

  return (
    <WordMemoryGame
      key={startPayload.serverStartAt}
      config={{
        serverStartAt: startPayload.serverStartAt,
        payload: { words: startPayload.words },
      }}
      onReady={() => { /* dev 환경에선 별도 처리 없음 */ }}
      onProgress={handleProgress}
      onComplete={handleComplete}
    />
  );
}

// ============================================================
//  서브 뷰 (간단한 임시 UI)
// ============================================================

function WaitingView({ connected }: { connected: boolean }): ReactElement {
  return (
    <div style={overlayStyle}>
      <div style={{ fontSize: 18, opacity: 0.85 }}>
        {connected ? '게임 시작 신호 대기 중…' : '서버 연결 중…'}
      </div>
    </div>
  );
}

function RoundResultView({ result }: { result: WordMemoryEndPayload }): ReactElement {
  return (
    <div style={overlayStyle}>
      <div style={{ fontSize: 24, marginBottom: 16, fontWeight: 'bold' }}>
        라운드 종료
      </div>
      <ol style={{ margin: 0, padding: 0, listStyle: 'none', textAlign: 'left' }}>
        {result.rankings.map((r) => (
          <li key={r.userId} style={{ padding: '4px 0', fontSize: 16 }}>
            {r.rank}위 — {r.nickname}: {r.score}점{' '}
            <span style={{ opacity: 0.7, fontSize: 13 }}>({r.detail})</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const overlayStyle: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#ffffff',
  fontFamily: 'Pretendard, sans-serif',
  background: '#0a0a0a',
};

// ============================================================
//  Payload 타입 (BE PROTOCOL.md와 1:1 매칭)
// ============================================================

interface WordMemoryStartPayload {
  serverStartAt: number;
  memorizeDurationSec: number;
  inputDurationSec: number;
  words: string[];
}

interface WordMemoryEndPayload {
  rankings: Array<{
    userId: string;
    nickname: string;
    score: number;
    rank: number;
    detail: string;
  }>;
  endedAt: number;
}
