import { useCallback } from 'react';
import { useAssetPreload } from './hooks/useAssetPreload';
import { ActiveGame } from './components/ActiveGame';
import { LoadingView } from './components/LoadingView';
import { LeaderboardSidebar } from './components/LeaderboardSidebar';
import type { LeaderboardSnapshot } from './App';
// 배경 이미지/사운드는 CloudFront(s3://space-arcade-assets/word/)에서 직접 로드.
// 번들 base64 인라인을 피해 첫 화면 진입 속도 확보.
import { RUIN_BACKGROUND_URL } from './assets/cdn';
import './WordMemoryGame.css';

/**
 * 단어 외우기 게임 모듈 진입점.
 *
 * [Shell과의 계약 — 2단계 마운트 지원]
 *   LOAD 단계에서 빈 config로 마운트 가능.
 *     - words 비어있거나 serverStartAt 없으면 LoadingView 표시
 *     - 배경 이미지 프리로드 후 onReady() 발화 → Shell이 START 신호 보내도 됨
 *   START 단계에서 props로 words/serverStartAt 주입.
 *     - ActiveGame 마운트되며 useWordMemoryGame 훅이 게임 상태 시작
 *
 * [콜백]
 *   - onReady(): 배경 이미지 로드 완료 시 1회. Shell이 LOAD→START 전환 가능.
 *   - onProgress({ score }): 정답 맞을 때마다 throttle(200ms) 호출.
 *   - onComplete({ score, detail, correctWords }): 90초 경과 시 1회.
 *     correctWords는 서버 검증용 — Shell 어댑터가 SUBMIT envelope으로 송신.
 */
interface WordMemoryGameProps {
  config: {
    payload?: { words?: string[] };
    serverStartAt?: number;
  };
  // BE LeaderboardBroadcaster가 500ms마다 보내는 실시간 순위 스냅샷. null이면 사이드바 미표시.
  leaderboard?: LeaderboardSnapshot | null;
  onReady: () => void;
  onProgress: (progress: { score: number }) => void;
  onComplete: (result: { score: number; detail: string; correctWords: string[] }) => void;
  /** BE serverNow 기반 wall-clock 보정 함수. Shell이 useServerClock에서 받아 주입. */
  getServerTime?: () => number;
}

export function WordMemoryGame({
  config,
  leaderboard,
  onReady,
  onProgress,
  onComplete,
  getServerTime,
}: WordMemoryGameProps) {
  // 배경 이미지 프리로드가 완료돼야 Shell에 ready 신호를 보낸다.
  // LoadingView/ActiveGame 어느 쪽이든 한 번만 발화.
  useAssetPreload(RUIN_BACKGROUND_URL, onReady);

  const words = config.payload?.words;
  const serverStartAt = config.serverStartAt;
  const isStartReady = !!(words && words.length > 0 && serverStartAt);

  // ActiveGame은 onProgress의 score를 number로 받지만 Shell은 객체로 기대 → 어댑터.
  const handleProgress = useCallback(
    (score: number) => onProgress({ score }),
    [onProgress],
  );

  return (
    <div className="wm-stage">
      <div
        className="wm-background"
        style={{ backgroundImage: `url(${RUIN_BACKGROUND_URL})` }}
      />

      {isStartReady ? (
        <ActiveGame
          words={words!}
          serverStartAt={serverStartAt!}
          onProgress={handleProgress}
          onComplete={onComplete}
          getServerTime={getServerTime}
        />
      ) : (
        <LoadingView />
      )}

      {/*
        실시간 랭킹 사이드바 — 화면 우측에 다른 플레이어 정답 수 표시.
        BE LeaderboardBroadcaster 첫 푸시 도착 전(보통 ~500ms)엔 미표시.
        MEMORIZE 페이즈엔 모두 0점이라 시각적 의미가 적지만 그대로 노출 (UX 일관성).
      */}
      {leaderboard && <LeaderboardSidebar snapshot={leaderboard} />}
    </div>
  );
}
