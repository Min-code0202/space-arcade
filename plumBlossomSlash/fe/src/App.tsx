import { useMemo, useState } from "react";
import {
  PlumBlossomSlashModule,
  usePlumBlossomSlashSocket,
} from "./features/plumBlossomSlash";
import type { RankingParticipant } from "./features/plumBlossomSlash";
import { PLUM_BLOSSOM_ASSETS } from "./features/plumBlossomSlash/assets";

function resolveQueryParam(key: string) {
  if (typeof window === "undefined") {
    return null;
  }
  return new URLSearchParams(window.location.search).get(key);
}

function App() {
  const [playerName] = useState(
    () =>
      resolveQueryParam("nickname") ??
      `수련자#${Math.floor(Math.random() * 9000) + 1000}`,
  );
  const roomId = resolveQueryParam("roomId") ?? undefined;
  const accessToken = resolveQueryParam("token") ?? undefined;

  const offlineMode = !accessToken || !roomId;
  const [offlineGameLoadAt] = useState(() =>
    offlineMode ? Date.now() : null,
  );

  const {
    liveRanking: serverRanking,
    gameLoadAt: serverGameLoadAt,
    sendScore,
    sendEnd,
  } = usePlumBlossomSlashSocket({ accessToken, roomId });

  const gameLoadAt = serverGameLoadAt ?? offlineGameLoadAt;

  const liveRanking = useMemo<RankingParticipant[] | null>(() => {
    if (!serverRanking) {
      return null;
    }
    return serverRanking.participants.map((entry) => ({
      nickname: entry.nickname,
      score: entry.score,
      floor: entry.floor,
      lastSuccessAt: entry.lastSuccessAt,
      rank: entry.rank,
      isCurrentPlayer: entry.nickname === playerName,
    }));
  }, [serverRanking, playerName]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,rgba(255,171,206,0.22),transparent_32%),linear-gradient(180deg,#140d15_0%,#26121c_42%,#120d16_100%)] px-3 py-4 text-rose-50 sm:px-4 lg:px-7">
      {gameLoadAt === null ? (
        <section className="mx-auto w-full max-w-[1280px]">
          <div className="relative mx-auto flex aspect-video w-full max-h-[calc(100vh-80px)] flex-col items-center justify-center gap-8 overflow-hidden rounded-[24px] border border-white/15 bg-[linear-gradient(180deg,rgba(255,252,255,0.12),rgba(255,255,255,0.02)),rgba(23,14,23,0.72)] shadow-[0_28px_90px_rgba(8,6,12,0.42)] backdrop-blur-[18px] sm:rounded-[30px] lg:rounded-[36px]">
            <img
              src={PLUM_BLOSSOM_ASSETS.logo}
              alt="매화일섬 로고"
              className="h-[clamp(3.5rem,7vw,6rem)] w-auto object-contain filter-[invert(1)_hue-rotate(180deg)_brightness(1.05)]"
              draggable={false}
            />
            <p className="text-center text-base font-semibold leading-7 text-[#f5e8d0] sm:text-lg [text-shadow:0_0_3px_rgba(0,0,0,1),0_2px_5px_rgba(0,0,0,0.85)]">
              다른 참가자를 기다리는 중입니다…
            </p>
          </div>
        </section>
      ) : (
        <PlumBlossomSlashModule
          playerName={playerName}
          gameLoadAt={gameLoadAt}
          liveRanking={liveRanking}
          sendScore={sendScore}
          sendEnd={sendEnd}
        />
      )}
    </main>
  );
}

export default App;
