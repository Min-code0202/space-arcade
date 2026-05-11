import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import type { GameModuleProps } from "../../types/game";
import { useMinigameSync } from "../../lib/minigameSync";
import { DrawingGame } from "./DrawingGame";
import type {
  DrawingEndPayload,
  DrawingRankEntry,
  DrawingRoundClosePayload,
  DrawingRoundRankPayload,
  DrawingStartPayload,
} from "./game/types";

/**
 * 셸 진입점.
 *
 * useMinigameSync로 DRAWING_START + 추가 이벤트 4종 구독.
 * 받은 데이터를 state로 보관해 DrawingGame에 props로 전달 — DrawingGame은 socket 직접 구독하지 않음.
 *
 * 1280×720 디자인 박스를 부모 16:9 박스에 fit (transform: scale, origin center).
 */
/**
 * GameModuleProps의 onEnd는 받기만 하고 호출하지 않음 — PLAGUE_APOTHECARY/MZ_TYPING 패턴.
 * 화면 전환은 BE의 GAME_INTERMEDIATE_RANK 도착 시 셸이 GameModule을 unmount하며 자동 처리한다.
 */
export default function DrawingShellAdapter({ socket, myNickname }: GameModuleProps) {
  const { roomId } = useParams<{ roomId: string }>();
  const rootRef = useRef<HTMLDivElement>(null);
  const designRef = useRef<HTMLDivElement>(null);

  const [roundClose, setRoundClose] = useState<DrawingRoundClosePayload | null>(null);
  const [roundRank, setRoundRank] = useState<DrawingRoundRankPayload | null>(null);
  const [endData, setEndData] = useState<DrawingEndPayload | null>(null);

  const matchInfo = useMinigameSync<DrawingStartPayload>({
    startEvent: "DRAWING_START",
    socket,
    roomId: roomId ?? "",
    normalize: normalizeDrawingStart,
    extraEvents: {
      DRAWING_ROUND_CLOSE: (payload) => {
        const v = normalizeRoundClose(payload);
        if (v) setRoundClose(v);
      },
      DRAWING_ROUND_RANK: (payload) => {
        const v = normalizeRoundRank(payload);
        if (v) setRoundRank(v);
      },
      DRAWING_END: (payload) => {
        const v = normalizeEnd(payload);
        if (v) setEndData(v);
      },
    },
  });

  // 1280×720 디자인 박스 → 부모 크기에 맞춰 scale (transform-origin: center).
  useEffect(() => {
    const root = rootRef.current;
    const design = designRef.current;
    if (!root || !design) return;
    const update = () => {
      const scale = Math.min(root.clientWidth / 1280, root.clientHeight / 720, 1);
      design.style.transform = `scale(${scale})`;
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(root);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={rootRef}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        ref={designRef}
        style={{
          position: "relative",
          width: 1280,
          height: 720,
          flexShrink: 0,
          transformOrigin: "center center",
        }}
      >
        <DrawingGame
          socket={socket}
          roomId={roomId ?? ""}
          myNickname={myNickname}
          matchInfo={matchInfo}
          roundClose={roundClose}
          roundRank={roundRank}
          endData={endData}
        />
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// normalize 함수들 — BE 응답을 타입화된 페이로드로 변환. 필수 필드 누락 시 null.
// ────────────────────────────────────────────────────────────────────────────

function normalizeDrawingStart(raw: unknown): DrawingStartPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.matchId !== "string") return null;
  if (typeof r.serverNow !== "number") return null;
  if (typeof r.scheduledStartAt !== "number") return null;
  if (typeof r.roundNumber !== "number") return null;
  if (typeof r.totalRounds !== "number") return null;
  if (typeof r.target !== "string") return null;
  return {
    matchId: r.matchId,
    serverNow: r.serverNow,
    scheduledStartAt: r.scheduledStartAt,
    playStartsAtEpochMs:
      typeof r.playStartsAtEpochMs === "number" ? r.playStartsAtEpochMs : r.scheduledStartAt,
    playEndsAtEpochMs:
      typeof r.playEndsAtEpochMs === "number" ? r.playEndsAtEpochMs : 0,
    durationSeconds: typeof r.durationSeconds === "number" ? r.durationSeconds : 20,
    roundNumber: r.roundNumber,
    totalRounds: r.totalRounds,
    target: r.target,
  };
}

function normalizeRoundClose(raw: unknown): DrawingRoundClosePayload | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.roundNumber !== "number") return null;
  return {
    roundNumber: r.roundNumber,
    playEndsAtEpochMs: typeof r.playEndsAtEpochMs === "number" ? r.playEndsAtEpochMs : 0,
  };
}

function normalizeRankEntry(raw: unknown): DrawingRankEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.nickname !== "string") return null;
  if (typeof r.rank !== "number") return null;
  if (typeof r.roundScore !== "number") return null;
  if (typeof r.totalScore !== "number") return null;
  return {
    nickname: r.nickname,
    rank: r.rank,
    roundScore: r.roundScore,
    totalScore: r.totalScore,
  };
}

function normalizeRoundRank(raw: unknown): DrawingRoundRankPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.roundNumber !== "number") return null;
  if (!Array.isArray(r.leaderboard)) return null;
  const leaderboard = r.leaderboard
    .map(normalizeRankEntry)
    .filter((e): e is DrawingRankEntry => e !== null);
  return { roundNumber: r.roundNumber, leaderboard };
}

function normalizeEnd(raw: unknown): DrawingEndPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.leaderboard)) return null;
  const leaderboard = r.leaderboard
    .map(normalizeRankEntry)
    .filter((e): e is DrawingRankEntry => e !== null);
  return { leaderboard };
}
