// ─────────────────────────────────────────────────────────────────────────────
// FROG_HOP App — phase 흐름 + STOMP 통신 + 점수 송신.
//
// [흐름]
//   1. mount → useMinigameSync (buffer consume + ROOM/PRIVATE 구독 + READY publish 없음)
//   2. FROG_HOP_START 수신/consume → seed/scheduledStartAt 추출
//   3. scheduledStartAt까지 WaitingForOthers
//   4. scheduledStartAt 도달 → "info" phase (5s IntroOverlay)
//   5. info 끝 → "ready" phase (3s 카운트다운, FrogHopGame mount되어 출발 줄 표시)
//   6. ready 끝 → "play" phase (50s 게임)
//   7. play 끝(50s 만료) → FROG_HOP_END_MINIGAME publish, "result" phase (7s ResultBoard)
//   8. result 끝 → onEnd(bestScore) 호출. GamePage가 between-games로 전환.
//
// [BE 프로토콜 — 내가 정함, BE가 맞춰야 함. PROTOCOL.md 참고]
//   서버→클라: FROG_HOP_START, FROG_HOP_RANKING_UPDATE, FROG_HOP_FINAL_RANKING
//   클라→서버: FROG_HOP_SCORE_UPDATE (1s throttled), FROG_HOP_END_MINIGAME
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from "react";
import type { Client } from "@stomp/stompjs";
import {
  useMinigameSync,
  useScheduledFlowStart,
  useServerClock,
  type MinigameStartCommon,
} from "../../lib/minigameSync";
import WaitingForOthers from "../../components/WaitingForOthers";
import { useRoomStore } from "../../store/roomStore";
import type { RankEntry } from "../../types/game";
import { FrogHopGame } from "./FrogHopGame";
import { IntroOverlay } from "./components/IntroOverlay";
import { ResultBoard, type FrogHopFinalRow } from "./components/ResultBoard";
import { FROG_HOP_AUDIO } from "./render/assetRegistry";
import { INFO_MS, PLAY_MS, READY_MS, RESULT_MS } from "./core/constants";

// ── BE 이벤트 명 ─────────────────────────────────────────────────────────────
const FROG_EVENTS = {
  START: "FROG_HOP_START",
  // 게임 모듈 mount 직후 BE에 "준비 완료" 송신 — BE가 모든 참가자 READY 받으면
  // FROG_HOP_START broadcast. 새로고침/재접속 사용자가 합류할 시간을 BE 측에서 제어.
  READY: "FROG_HOP_READY",
  SCORE_UPDATE: "FROG_HOP_SCORE_UPDATE",
  RANKING_UPDATE: "FROG_HOP_RANKING_UPDATE",
  END: "FROG_HOP_END_MINIGAME",
  FINAL_RANKING: "FROG_HOP_FINAL_RANKING",
} as const;

const ROOM_DEST = (roomId: string) => `/app/room/${roomId}`;

// 점수 송신 throttle — 1초마다, 변경 없으면 skip.
const SCORE_SEND_INTERVAL_MS = 1000;

// BE FINAL이 늦게 와도 결과 phase는 끝나야 하므로 안전망.
const SAFETY_TIMEOUT_MS = INFO_MS + READY_MS + PLAY_MS + RESULT_MS + 8_000;

interface FrogHopMatchInfo extends MinigameStartCommon {
  seed: number;
}

function normalizeFrogStart(raw: unknown): FrogHopMatchInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const matchId = typeof r.matchId === "string" ? r.matchId : null;
  const serverNow = toEpochMs(r.serverNow);
  const scheduledStartAt = toEpochMs(r.scheduledStartAt);
  const seed = typeof r.seed === "number" ? r.seed : null;
  if (
    matchId == null ||
    serverNow == null ||
    scheduledStartAt == null ||
    seed == null
  ) {
    return null;
  }
  return { matchId, serverNow, scheduledStartAt, seed };
}

function toEpochMs(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const ms = Date.parse(v);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

interface AppProps {
  roomId: string;
  myNickname: string;
  socket: Client;
  liveRanking: RankEntry[];
  onEnd: (score: number, finalRanking?: RankEntry[]) => void;
}

export default function App({
  roomId,
  myNickname,
  socket,
  liveRanking,
  onEnd,
}: AppProps) {
  const [finalRanking, setFinalRanking] = useState<FrogHopFinalRow[] | null>(
    null,
  );
  // FROG_HOP_RANKING_UPDATE 자체 수신용 — 게임 진행 중 실시간 갱신. props.liveRanking은 게임 간 누적이라 stale.
  const [inGameRanking, setInGameRanking] = useState<RankEntry[] | null>(null);
  const [, setTick] = useState(0); // 시간 흐름에 따른 phase 자동 재계산용
  // 최종 점수 — state로 보관해 ResultBoard 재렌더 trigger. ref 하나만 쓰면 ResultBoard 마운트
  // 시점에 0 캡처돼 화면에 0점 표기되는 버그 발생 (handlePlayEnd가 phase 전환과 한 프레임 어긋날 때).
  const [finalScore, setFinalScore] = useState<number>(0);
  const onEndSentRef = useRef(false);

  // DEV 전용 — socket 없을 때만 mock liveRanking 주입. 운영에선 절대 안 들어감.
  // BE liveRanking이 빈 배열일 땐 그냥 빈 배열을 GameHud에 전달 ("랭킹 대기 중" 표시).
  // dev mock은 useState로 보관 — onScoreTick에서 본인 점수를 실시간 반영해 갱신한다.
  // 매치 시작 시 보여줄 placeholder ranking — 모든 참여자 0점, 다 1등(공동) 으로 표시.
  // BE의 첫 RANKING_UPDATE 도착 전 "랭킹 대기 중" 공백 제거. 값 갱신되면 자동 교체.
  const participants = useRoomStore((s) => s.participants);
  const placeholderLiveRanking: RankEntry[] = participants.map((p) => ({
    nickname: p.nickname,
    rank: 1,
    score: 0,
  }));

  const isDevMock = import.meta.env.DEV && !socket?.connected;
  const [devLiveRanking, setDevLiveRanking] = useState<RankEntry[]>(() =>
    buildDevMockLiveRanking(myNickname, 0),
  );
  useEffect(() => {
    if (!isDevMock) return;
    setDevLiveRanking(buildDevMockLiveRanking(myNickname, 0));
  }, [isDevMock, myNickname]);
  // 우선순위: DEV mock → BE 실시간 (FROG_HOP_RANKING_UPDATE) → props (게임 간 누적, stale)
  //   → placeholder (참여자 0점 1등) → 빈 배열.
  // placeholder는 BE 첫 응답 도착 전 "랭킹 대기 중" 공백을 막기 위한 fallback.
  // BE 데이터를 신뢰 — FE에서 본인 점수 덮어쓰기 같은 hack 안 함. stale은 BE 측에서 해결.
  const beLive = inGameRanking ?? (liveRanking.length > 0 ? liveRanking : null);
  const effectiveLiveRanking: RankEntry[] = isDevMock
    ? devLiveRanking
    : (beLive ?? placeholderLiveRanking);

  // READY publish 제거 — BE는 절대시각 broadcast 모델 (다른 게임과 동일).
  // BE는 자체 schedule로 scheduledStartAt 절대시각을 정해 START를 broadcast하고,
  // 클라이언트는 useScheduledFlowStart로 그 시각까지 대기. 늦은 클라이언트는 catch-up.

  // 배경음 — 매치 동안 loop. 무적 중엔 1.5배속.
  const bgmAudioRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const audio = new Audio(FROG_HOP_AUDIO.bgm);
    audio.loop = true;
    audio.volume = 0.2;
    bgmAudioRef.current = audio;
    audio.play().catch(() => {});
    return () => {
      bgmAudioRef.current = null;
      try {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      } catch {
        /* noop */
      }
    };
  }, []);

  const matchInfoFromSync = useMinigameSync<FrogHopMatchInfo>({
    startEvent: FROG_EVENTS.START,
    socket,
    roomId,
    normalize: normalizeFrogStart,
    extraEvents: {
      [FROG_EVENTS.FINAL_RANKING]: (payload) => {
        const rows = parseFinalRankings(payload);
        if (rows) setFinalRanking(rows);
      },
      // 게임 진행 중 실시간 랭킹 — props.liveRanking은 게임 간 누적(stale)이므로 자체 수신해 갱신.
      [FROG_EVENTS.RANKING_UPDATE]: (payload) => {
        const rows = parseRankingUpdate(payload);
        if (rows) setInGameRanking(rows);
      },
    },
  });

  // DEV: 소켓 없으면 mock matchInfo 주입.
  const [devMatchInfo, setDevMatchInfo] = useState<FrogHopMatchInfo | null>(
    null,
  );
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (socket?.connected) return;
    if (matchInfoFromSync || devMatchInfo) return;
    const now = Date.now();
    setDevMatchInfo({
      matchId: "dev-frog",
      serverNow: now,
      scheduledStartAt: now + 1500,
      seed: 42,
    });
  }, [socket, matchInfoFromSync, devMatchInfo]);

  const matchInfo = matchInfoFromSync ?? devMatchInfo;
  const flowStarted = useScheduledFlowStart(matchInfo);
  // BE serverNow 기반 wall-clock 보정 — FE 시계 skew로 인한 phase 어긋남 방지.
  const { getServerTime } = useServerClock(matchInfo);

  // ── 페이즈 절대시각 계산 ───────────────────────────────────────────────────
  // info 5s + ready 3s + play 50s + result 7s = 65s 고정.
  const phaseTimes = matchInfo
    ? {
        infoStart: matchInfo.scheduledStartAt,
        readyStart: matchInfo.scheduledStartAt + INFO_MS,
        playStart: matchInfo.scheduledStartAt + INFO_MS + READY_MS,
        playEnd: matchInfo.scheduledStartAt + INFO_MS + READY_MS + PLAY_MS,
        resultEnd:
          matchInfo.scheduledStartAt + INFO_MS + READY_MS + PLAY_MS + RESULT_MS,
      }
    : null;

  // DEV mock final ranking은 handlePlayEnd 안에서 본인 score 받아 직접 생성.
  // (시간 기반 useEffect로 미리 생성하면 handlePlayEnd 보다 먼저 실행되어 score=0 캡처됨.)

  // 시간 진행에 따라 phase 자동 갱신 — 매 phase 경계마다 setTimeout으로 강제 재렌더.
  // 비교 기준은 BE 보정된 getServerTime() — 클라이언트 시계 skew 영향 X.
  useEffect(() => {
    if (!phaseTimes) return;
    const now = getServerTime();
    const boundaries = [
      phaseTimes.readyStart,
      phaseTimes.playStart,
      phaseTimes.playEnd,
      phaseTimes.resultEnd,
    ];
    const timeouts = boundaries
      .map((b) => b - now)
      .filter((d) => d > 0)
      .map((d) => window.setTimeout(() => setTick((x) => x + 1), d));
    return () => timeouts.forEach((t) => window.clearTimeout(t));
  }, [
    phaseTimes?.readyStart,
    phaseTimes?.playStart,
    phaseTimes?.playEnd,
    phaseTimes?.resultEnd,
    getServerTime,
  ]);

  // ── 점수 송신 — 1초마다 throttled, 마지막 전송과 같으면 skip ───────────────
  // 수영 모델: 점수=highestRow×10. combo 폐기. row만 송신해도 충분.
  const pendingScoreRef = useRef<{
    score: number;
    bestScore: number;
    row: number;
  } | null>(null);
  const lastSentRef = useRef<typeof pendingScoreRef.current>(null);

  useEffect(() => {
    if (!socket || !roomId) return;
    const interval = window.setInterval(() => {
      const p = pendingScoreRef.current;
      if (!p || !socket.connected) return;
      const last = lastSentRef.current;
      if (
        last &&
        last.score === p.score &&
        last.bestScore === p.bestScore &&
        last.row === p.row
      ) {
        return;
      }
      socket.publish({
        destination: ROOM_DEST(roomId),
        body: JSON.stringify({
          eventType: FROG_EVENTS.SCORE_UPDATE,
          payload: p,
        }),
      });
      lastSentRef.current = { ...p };
    }, SCORE_SEND_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [socket, roomId]);

  const handleScoreTick = useCallback(
    (snap: {
      score: number;
      bestScore: number;
      row: number;
      goldenActive: boolean;
    }) => {
      pendingScoreRef.current = {
        score: snap.score,
        bestScore: snap.bestScore,
        row: snap.row,
      };
      // 무적 상태면 BGM 1.5배속, 아니면 1배속. 매 tick 적용 (저렴).
      const a = bgmAudioRef.current;
      if (a) {
        const target = snap.goldenActive ? 1.5 : 1;
        if (a.playbackRate !== target) a.playbackRate = target;
      }
      // dev mock liveRanking 본인 점수 실시간 반영 — bestScore로 mock 재정렬.
      if (isDevMock) {
        setDevLiveRanking((prev) => {
          const me = myNickname?.trim() || "나";
          const meRow = prev.find((r) => r.nickname === me);
          if (meRow && meRow.score === snap.bestScore) return prev;
          return buildDevMockLiveRanking(myNickname, snap.bestScore);
        });
      }
    },
    [isDevMock, myNickname],
  );

  // ── play 종료 — END publish ──────────────────────────────────────────────
  const finalScoreRef = useRef<number>(0);
  const handlePlayEnd = useCallback(
    (bestScore: number) => {
      finalScoreRef.current = bestScore;
      setFinalScore(bestScore);
      // 무적 상태로 게임 종료된 케이스 — onScoreTick이 더 안 불려 playbackRate가 1.5배에 stuck.
      // 여기서 명시적으로 1배 복귀.
      if (bgmAudioRef.current) bgmAudioRef.current.playbackRate = 1;
      if (socket?.connected && roomId) {
        socket.publish({
          destination: ROOM_DEST(roomId),
          body: JSON.stringify({
            eventType: FROG_EVENTS.END,
            payload: { score: bestScore },
          }),
        });
      }
      // DEV / standalone dev page에서 BE FINAL이 안 올 경우 mock final ranking 생성.
      // env.DEV(=npm run dev) OR window.__FROG_HOP_MOCK__(=dev/main.tsx 표식)일 때만 활성.
      // 운영 lobby flow는 둘 다 false라 절대 발현 X.
      const isMockEnv =
        import.meta.env.DEV ||
        (typeof window !== "undefined" &&
          (window as unknown as { __FROG_HOP_MOCK__?: boolean })
            .__FROG_HOP_MOCK__ === true);
      if (isMockEnv) {
        setFinalRanking((prev) => {
          if (prev) return prev;
          const meName = myNickname?.trim() || "나";
          const others: { nickname: string; score: number }[] = [
            { nickname: "황금개구리", score: 480 },
            { nickname: "물보라", score: 420 },
            { nickname: "수련왕", score: 360 },
            { nickname: "악어조련사", score: 310 },
            { nickname: "연꽃탐험가", score: 270 },
            { nickname: "물장구#42", score: 220 },
            { nickname: "초록방랑자", score: 150 },
          ];
          const all = [...others, { nickname: meName, score: bestScore }];
          all.sort((a, b) => b.score - a.score);
          return all.map((r, i) => ({ ...r, rank: i + 1 }));
        });
      }
    },
    [socket, roomId, myNickname],
  );

  // ── result phase 종료 → onEnd(bestScore) ──────────────────────────────────
  const handleResultDone = useCallback(() => {
    if (onEndSentRef.current) return;
    onEndSentRef.current = true;
    onEnd(finalScoreRef.current);
  }, [onEnd]);

  // ── 안전망 — BE FINAL이 끝까지 안 와도 onEnd ──────────────────────────────
  useEffect(() => {
    if (!matchInfo) return;
    const t = window.setTimeout(() => {
      if (onEndSentRef.current) return;
      console.warn("[FROG_HOP] safety timeout — forcing onEnd");
      onEndSentRef.current = true;
      onEnd(finalScoreRef.current);
    }, SAFETY_TIMEOUT_MS);
    return () => window.clearTimeout(t);
  }, [matchInfo?.matchId, onEnd]);

  // ── 매치 변경 시 상태 리셋 ───────────────────────────────────────────────
  // setState는 render 중 직접 호출 (React 공식 "props 변경 시 state 조정" 패턴) — useEffect로
  // 미루면 cascading render lint 트리거. ref만 effect에서 reset (cascade 없음).
  const [lastMatchId, setLastMatchId] = useState<string | null>(null);
  const currentMatchId = matchInfo?.matchId ?? null;
  if (currentMatchId !== lastMatchId) {
    setLastMatchId(currentMatchId);
    setFinalRanking(null);
    setFinalScore(0);
  }
  useEffect(() => {
    if (!matchInfo) return;
    finalScoreRef.current = 0;
    onEndSentRef.current = false;
    pendingScoreRef.current = null;
    lastSentRef.current = null;
  }, [matchInfo?.matchId]);

  // ── 렌더 ──────────────────────────────────────────────────────────────────
  if (!matchInfo || !phaseTimes) {
    return <WaitingForOthers />;
  }
  if (!flowStarted) {
    return <WaitingForOthers />;
  }

  // BE 보정 시각 기준 phase — 모든 클라가 같은 시점에 전환.
  const now = getServerTime();
  let phase: "info" | "ready" | "play" | "result" = "info";
  if (now >= phaseTimes.readyStart) phase = "ready";
  if (now >= phaseTimes.playStart) phase = "play";
  if (now >= phaseTimes.playEnd) phase = "result";

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        background: "#0c1c2c",
        overflow: "hidden",
      }}
    >
      {/* 캔버스는 항상 살아있음 — info(시작 안내)와 result(결과)에서도 캔버스를 그대로 두고
          그 위에 blur overlay만 띄워 정지된 배경처럼 보이게 한다. */}
      <FrogHopGame
        seed={matchInfo.seed}
        phase={phase}
        playStartAt={phaseTimes.playStart}
        frozen={phase === "result"}
        liveRanking={effectiveLiveRanking}
        myNickname={myNickname}
        onPlayEnd={handlePlayEnd}
        onScoreTick={handleScoreTick}
      />

      {phase === "info" && <IntroOverlay />}
      {phase === "result" && (
        <ResultBoard
          myNickname={myNickname}
          myScore={finalScore}
          // BE FINAL_RANKING 도착 전엔 좌측 live ranking을 그대로 fallback (빈 배열도 그대로 넘김).
          // ResultBoard가 본인 1행 합성으로 즉시 표시 — BE 응답까지 공백 없음. FINAL 도착하면 자동 교체.
          rankings={finalRanking ?? effectiveLiveRanking}
          onComplete={handleResultDone}
        />
      )}
    </div>
  );
}

// DEV mock liveRanking — 좌상단 보드가 어떻게 보이는지 미리 확인용. 운영엔 안 들어감.
// 본인 score는 onScoreTick에서 실시간 갱신해 ranking 자동 재정렬.
function buildDevMockLiveRanking(
  myNickname: string,
  myScore: number,
): RankEntry[] {
  const me = myNickname?.trim() || "나";
  const others = [
    { nickname: "황금개구리", score: 380 },
    { nickname: "물보라", score: 320 },
    { nickname: "수련왕", score: 270 },
    { nickname: "악어조련사", score: 210 },
    { nickname: "초록방랑자", score: 110 },
  ];
  const all = [...others, { nickname: me, score: myScore }];
  all.sort((a, b) => b.score - a.score);
  return all.map((r, i) => ({ ...r, rank: i + 1 }));
}

// 점수 내림차순 + 1224 (competition) 랭킹 — 동점은 같은 등수, 다음 등수는 인원만큼 점프.
// BE는 단순 순차(1,2,3,4,5)로 보내므로 FE에서 동점 보정. 다른 게임(GamePage)과 동일 패턴.
function computeRanks1224<T extends { score: number; rank: number }>(entries: T[]): T[] {
  const sorted = [...entries].sort((a, b) => b.score - a.score);
  let curRank = 0;
  let prevScore: number | null = null;
  return sorted.map((e, i) => {
    if (prevScore === null || e.score !== prevScore) {
      curRank = i + 1;
      prevScore = e.score;
    }
    return { ...e, rank: curRank };
  });
}

// BE RANKING_UPDATE payload → RankEntry[]
// 기대 형태: { rankings: [{ nickname, rank, score }, ...] } 또는 배열 그대로.
function parseRankingUpdate(raw: unknown): RankEntry[] | null {
  let arr: unknown;
  if (Array.isArray(raw)) arr = raw;
  else if (raw && typeof raw === "object" && "rankings" in raw) {
    arr = (raw as { rankings: unknown }).rankings;
  } else return null;
  if (!Array.isArray(arr)) return null;
  const out: RankEntry[] = [];
  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const nickname = typeof r.nickname === "string" ? r.nickname : null;
    const rank = typeof r.rank === "number" ? r.rank : null;
    const score = typeof r.score === "number" ? r.score : null;
    if (nickname == null || rank == null || score == null) continue;
    out.push({ nickname, rank, score });
  }
  return computeRanks1224(out);
}

// BE FINAL_RANKING payload → FrogHopFinalRow[]
// 기대 형태: { rankings: [{ nickname, rank, score }, ...] } 또는 배열 그대로.
function parseFinalRankings(raw: unknown): FrogHopFinalRow[] | null {
  let arr: unknown;
  if (Array.isArray(raw)) arr = raw;
  else if (raw && typeof raw === "object" && "rankings" in raw) {
    arr = (raw as { rankings: unknown }).rankings;
  } else return null;
  if (!Array.isArray(arr)) return null;
  const out: FrogHopFinalRow[] = [];
  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const nickname = typeof r.nickname === "string" ? r.nickname : null;
    const rank = typeof r.rank === "number" ? r.rank : null;
    const score = typeof r.score === "number" ? r.score : null;
    if (nickname == null || rank == null || score == null) continue;
    out.push({ nickname, rank, score });
  }
  return computeRanks1224(out);
}
