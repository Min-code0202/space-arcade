import { CarrotDefenseGame } from "./CarrotDefenseGame";
import { GAME_TITLE } from "./config/gameConfig";
import { useCarrotRaidSocket } from "./socket/useCarrotRaidSocket";

const GAME_TITLE_OUTLINE = "rgba(88,54,32,0.82)";

function resolveQueryParam(key: string) {
  if (typeof window === "undefined") {
    return null;
  }
  return new URLSearchParams(window.location.search).get(key);
}

function App() {
  const nickname = resolveQueryParam("nickname")?.trim() || "Me";
  const roomId = resolveQueryParam("roomId") ?? undefined;
  const accessToken = resolveQueryParam("token") ?? undefined;

  const {
    matchInfo,
    liveRanking,
    finalRanking,
    gameLoadAt,
    sendScore,
    sendEnd,
  } = useCarrotRaidSocket({ accessToken, roomId });

  if (gameLoadAt === null) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-[#2b1a0c] px-4 text-[#fff3d2]">
        <h1
          className="m-0 text-center text-[clamp(2.5rem,4.6vw,4.8rem)] leading-[0.9] tracking-[-0.03em] text-[#fff7df]"
          style={{
            textShadow: `-3px -3px 0 ${GAME_TITLE_OUTLINE}, 0 -3px 0 ${GAME_TITLE_OUTLINE}, 3px -3px 0 ${GAME_TITLE_OUTLINE}, -3px 0 0 ${GAME_TITLE_OUTLINE}, 3px 0 0 ${GAME_TITLE_OUTLINE}, -3px 3px 0 ${GAME_TITLE_OUTLINE}, 0 3px 0 ${GAME_TITLE_OUTLINE}, 3px 3px 0 ${GAME_TITLE_OUTLINE}, 0 10px 20px rgba(65,38,18,0.18)`,
          }}
        >
          {GAME_TITLE}
        </h1>
        <p className="text-center text-base font-semibold leading-7 sm:text-lg [text-shadow:0_0_3px_rgba(0,0,0,1),0_2px_5px_rgba(0,0,0,0.85)]">
          다른 참가자를 기다리는 중입니다…
        </p>
      </main>
    );
  }

  return (
    <CarrotDefenseGame
      nickname={nickname}
      matchInfo={matchInfo}
      liveRanking={liveRanking}
      finalRanking={finalRanking}
      sendScore={sendScore}
      sendEnd={sendEnd}
    />
  );
}

export default App;
