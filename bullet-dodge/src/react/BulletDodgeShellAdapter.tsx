import { useCallback, useState, type ReactElement } from 'react';
import { BulletDodge } from './BulletDodge';
import type { BulletDodgeResult } from '../core/types';
import { useStompShell, type StompEnvelope } from './useStompShell';

export interface BulletDodgeShellAdapterProps {
  /** STOMP broker URL. 예: ws://localhost:8080/ws-connect */
  brokerURL: string;
  /** JWT access token (Authorization 헤더에 Bearer로 붙음). */
  accessToken: string;
  /** 방 ID (공통 프레임워크가 발급). */
  roomId: string;
}

/**
 * BulletDodge를 공통 Shell(STOMP envelope 패턴)에 연결하는 얇은 어댑터.
 *
 * [흐름]
 *   1. STOMP 연결 → /topic/room/{roomId} 구독
 *   2. BULLET_DODGE_START 수신 → seed 추출 → BulletDodge 마운트
 *   3. BulletDodge.onResult → 사망/클리어 분기 → 서버에 envelope 발행
 *      - DEAD: BULLET_DODGE_DEATH { survivalTimeSec }
 *      - CLEARED: BULLET_DODGE_CLEAR {}
 *   4. BULLET_DODGE_END 수신 → 결과 화면 표시
 *
 * [Shell이 LOAD/START 분리하는 경우]
 *   GAME_LOAD가 먼저 와서 모듈 로딩을 트리거하지만, 이 어댑터는 GAME_LOAD를
 *   직접 다루지 않는다 (Shell의 책임). BULLET_DODGE_START만 받으면 된다.
 */
export function BulletDodgeShellAdapter({
  brokerURL,
  accessToken,
  roomId,
}: BulletDodgeShellAdapterProps): ReactElement {
  // BE에서 받은 seed (BULLET_DODGE_START). 이 값이 set되어야 게임 마운트.
  const [seed, setSeed] = useState<number | null>(null);
  // 라운드 종료 후 결과 화면 표시.
  const [endResult, setEndResult] = useState<BulletDodgeEndPayload | null>(null);
  // 토스트용 마지막 사망/클리어 이벤트.
  const [lastEvent, setLastEvent] = useState<BulletDodgeUpdatePayload | null>(null);

  const handleMessage = useCallback((envelope: StompEnvelope) => {
    switch (envelope.eventType) {
      case 'BULLET_DODGE_START': {
        const p = envelope.payload as BulletDodgeStartPayload;
        // 라운드 재진입 시에도 동일 컴포넌트를 reset하기 위해 새 seed로 갱신.
        setSeed(p.seed);
        setEndResult(null);
        setLastEvent(null);
        return;
      }
      case 'BULLET_DODGE_UPDATE': {
        setLastEvent(envelope.payload as BulletDodgeUpdatePayload);
        return;
      }
      case 'BULLET_DODGE_END': {
        setEndResult(envelope.payload as BulletDodgeEndPayload);
        return;
      }
      // 공통 흐름 이벤트(GAME_LOAD/INTERMEDIATE_RANK/END 등)는 Shell이 다룸 — 여기선 무시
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

  // 게임 종료 시 호출 — 사망/클리어 분기해 서버에 보고.
  const handleResult = useCallback(
    (result: BulletDodgeResult) => {
      if (result.cleared) {
        shell.send({ eventType: 'BULLET_DODGE_CLEAR', payload: {} });
      } else {
        shell.send({
          eventType: 'BULLET_DODGE_DEATH',
          payload: { survivalTimeSec: result.survivalTimeSec },
        });
      }
    },
    [shell],
  );

  // 라운드 종료 후엔 결과만 띄우고 게임은 언마운트
  if (endResult) {
    return <RoundResultView result={endResult} />;
  }

  // 아직 START 못 받음
  if (seed === null) {
    return <WaitingView connected={shell.connected} />;
  }

  // key={seed}로 라운드마다 BulletDodge가 깨끗이 재마운트되도록
  return (
    <>
      <BulletDodge key={seed} seed={seed} onResult={handleResult} />
      {lastEvent && <FinishedToast event={lastEvent} />}
    </>
  );
}

// ============================================================
//  서브 뷰 (간단한 임시 UI — 디자인 시스템 붙기 전 단계)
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

function FinishedToast({ event }: { event: BulletDodgeUpdatePayload }): ReactElement {
  const text = event.cleared
    ? `${event.nickname} 클리어!`
    : `${event.nickname} 탈락 (${event.survivalTimeSec.toFixed(1)}s)`;
  return (
    <div
      style={{
        position: 'absolute',
        top: 60,
        left: '50%',
        transform: 'translateX(-50%)',
        background: 'rgba(0, 0, 0, 0.6)',
        padding: '6px 16px',
        borderRadius: 6,
        fontSize: 14,
        color: event.cleared ? '#00ffcc' : '#ff6b6b',
        zIndex: 30,
      }}
    >
      {text}
    </div>
  );
}

function RoundResultView({ result }: { result: BulletDodgeEndPayload }): ReactElement {
  return (
    <div style={overlayStyle}>
      <div style={{ fontSize: 24, marginBottom: 16, fontWeight: 'bold' }}>
        라운드 종료
      </div>
      <ol style={{ margin: 0, padding: 0, listStyle: 'none', textAlign: 'left' }}>
        {result.rankings.map((r) => (
          <li key={r.userId} style={{ padding: '4px 0', fontSize: 16 }}>
            {r.rank}위 — {r.nickname}: {r.score}점{' '}
            <span style={{ opacity: 0.7, fontSize: 13 }}>
              ({r.survivalTimeSec.toFixed(1)}s{r.cleared ? ' 클리어' : ''})
            </span>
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

interface BulletDodgeStartPayload {
  seed: number;
  serverStartAt: number;
  gameDurationSec: number;
  phaseDurationSec: number;
}

interface BulletDodgeUpdatePayload {
  finishedCount: number;
  totalCount: number;
  userId: number;
  nickname: string;
  survivalTimeSec: number;
  cleared: boolean;
}

interface BulletDodgeEndPayload {
  rankings: Array<{
    userId: number;
    nickname: string;
    survivalTimeSec: number;
    rank: number;
    score: number;
    cleared: boolean;
  }>;
  endedAt: number;
}
