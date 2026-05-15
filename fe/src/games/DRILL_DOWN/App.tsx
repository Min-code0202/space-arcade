import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
} from "react";
import type { Client } from "@stomp/stompjs";
import { DrillDown } from "./DrillDown";
import WaitingForOthers from "../../components/WaitingForOthers";
import {
  useMinigameSync,
  useScheduledFlowStart,
  type MinigameStartCommon,
} from "../../lib/minigameSync";
import type { DrillDownResult } from "./core/types";
import type { RankEntry } from "../../types/game";
import "./DrillDownApp.css";

/**
 * DrillDown 통합 셸 어댑터(라이프사이클 wrapper).
 *
 * BULLET_DODGE 패턴을 그대로 따름.
 * [흐름]
 *   1. 마운트 → useMinigameSync (buffer consume + ROOM/PRIVATE 구독)
 *   2. DRILL_DOWN_START 수신 → seed/serverStartAt 추출
 *   3. scheduledStartAt 도달 후 IntroOverlay 5초
 *   4. DrillDown 마운트 → 60초 플레이 → onResult
 *   5. onResult → DRILL_DOWN_FINISH publish + WaitingForOthersView
 *   6. DRILL_DOWN_END 수신 → FinalResultBoard 7초 → onEnd
 *
 * [BE 프로토콜] (확정 전, scaffold 단계)
 *   서버→클라: DRILL_DOWN_START / DRILL_DOWN_UPDATE / DRILL_DOWN_END
 *   클라→서버: DRILL_DOWN_PROGRESS / DRILL_DOWN_FINISH
 */

/** BE 종료 스케줄 + 여유. 12s 대기 + 3s 카운트 + 60s 플레이 = 75s. */
const SAFETY_TIMEOUT_MS = 85_000;

/** scheduledStartAt 도달 후 IntroOverlay 노출 시간(게임 설명). */
const INTRO_DURATION_MS = 5_000;

interface AppProps {
  roomId: string;
  myNickname: string;
  socket: Client;
  onEnd: (score: number, finalRanking?: RankEntry[]) => void;
}

interface DrillDownMatchInfo extends MinigameStartCommon {
  seed: number;
  gameDurationSec: number;
}

function normalizeStart(raw: unknown): DrillDownMatchInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const matchId = typeof r.matchId === "string" ? r.matchId : null;
  const serverNow = typeof r.serverNow === "number" ? r.serverNow : null;
  const scheduledStartAt =
    typeof r.scheduledStartAt === "number" ? r.scheduledStartAt : null;
  const seed = typeof r.seed === "number" ? r.seed : null;
  const gameDurationSec =
    typeof r.gameDurationSec === "number" ? r.gameDurationSec : 60;
  if (
    matchId == null ||
    serverNow == null ||
    scheduledStartAt == null ||
    seed == null
  ) {
    return null;
  }
  return { matchId, serverNow, scheduledStartAt, seed, gameDurationSec };
}

interface DrillDownUpdatePayload {
  finishedCount: number;
  totalCount: number;
  userId: number;
  nickname: string;
  finalDepth: number;
}

interface DrillDownEndPayload {
  rankings: Array<{
    userId: number;
    nickname: string;
    finalDepth: number;
    rank: number;
    score: number;
  }>;
  endedAt: number;
}

interface DrillDownRankingUpdatePayload {
  rankings: Array<{
    nickname: string;
    rank: number;
    depth: number;
  }>;
}

export default function App({
  roomId,
  socket,
  myNickname,
  onEnd,
}: AppProps): ReactElement {
  const [, setIntroTick] = useState(0);
  const [endResult, setEndResult] = useState<DrillDownEndPayload | null>(null);
  const [lastEvent, setLastEvent] = useState<DrillDownUpdatePayload | null>(
    null,
  );
  const [isLocalEnded, setIsLocalEnded] = useState(false);
  const [liveRanking, setLiveRanking] = useState<
    Array<{ nickname: string; depth: number }>
  >([]);

  const onEndSentRef = useRef(false);
  const pendingPublishRef = useRef<
    Array<{ destination: string; body: string }>
  >([]);

  // 큐 flush — 소켓 끊김 시 재연결 후 자동 전송. BULLET_DODGE와 동일 패턴.
  useEffect(() => {
    if (!socket) return;
    const flushInterval = setInterval(() => {
      if (!socket.connected || pendingPublishRef.current.length === 0) return;
      const drain = pendingPublishRef.current;
      pendingPublishRef.current = [];
      drain.forEach((msg) => {
        try {
          socket.publish(msg);
        } catch (err) {
          console.warn("[DrillDownApp] retry publish failed, re-queue:", err);
          pendingPublishRef.current.push(msg);
        }
      });
    }, 500);
    return () => clearInterval(flushInterval);
  }, [socket]);

  const safePublish = useCallback(
    (destination: string, body: string) => {
      if (socket?.connected) {
        try {
          socket.publish({ destination, body });
          return;
        } catch (err) {
          console.warn("[DrillDownApp] publish failed, queueing:", err);
        }
      } else {
        console.warn(
          "[DrillDownApp] socket disconnected, queueing:",
          destination,
        );
      }
      pendingPublishRef.current.push({ destination, body });
    },
    [socket],
  );

  const matchInfoFromSync = useMinigameSync<DrillDownMatchInfo>({
    startEvent: "DRILL_DOWN_START",
    socket,
    roomId,
    normalize: normalizeStart,
    extraEvents: {
      DRILL_DOWN_UPDATE: (p) => setLastEvent(p as DrillDownUpdatePayload),
      DRILL_DOWN_END: (p) => setEndResult(p as DrillDownEndPayload),
      DRILL_DOWN_RANKING_UPDATE: (p) => {
        const payload = p as DrillDownRankingUpdatePayload;
        setLiveRanking(
          payload.rankings.map((r) => ({ nickname: r.nickname, depth: r.depth })),
        );
      },
    },
  });

  // DEV: 소켓 없으면 mock matchInfo 주입
  const [devMatchInfo, setDevMatchInfo] = useState<DrillDownMatchInfo | null>(
    null,
  );
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (socket?.connected) return;
    if (matchInfoFromSync || devMatchInfo) return;
    const now = Date.now();
    setDevMatchInfo({
      matchId: "dev-drill",
      serverNow: now,
      scheduledStartAt: now + 2000,
      seed: 24680,
      gameDurationSec: 60,
    });
  }, [socket, matchInfoFromSync, devMatchInfo]);

  const matchInfo = matchInfoFromSync ?? devMatchInfo;
  const seed = matchInfo?.seed ?? null;

  const flowStarted = useScheduledFlowStart(matchInfo);

  const introEndAt = matchInfo
    ? matchInfo.scheduledStartAt + INTRO_DURATION_MS
    : null;

  const introDone = introEndAt !== null && Date.now() >= introEndAt;

  useEffect(() => {
    if (!matchInfo) return;
    setEndResult(null);
    setLastEvent(null);
    setIsLocalEnded(false);
    setLiveRanking([]);
    onEndSentRef.current = false;
  }, [matchInfo?.matchId]);

  // 인트로 종료 시각에 강제 재렌더
  useEffect(() => {
    if (!flowStarted || introEndAt === null || introDone) return;
    const remaining = introEndAt - Date.now();
    if (remaining <= 0) return;
    const t = setTimeout(() => setIntroTick((x) => x + 1), remaining);
    return () => clearTimeout(t);
  }, [flowStarted, introEndAt, introDone]);

  // 1초 주기 PROGRESS 송신 — 라이브 랭킹(추후) / 디버깅용. 깊이 변경 있을 때만 호출됨.
  const handleProgress = useCallback(
    (depth: number) => {
      const destination = `/app/room/${roomId}`;
      const body = JSON.stringify({
        eventType: "DRILL_DOWN_PROGRESS",
        payload: { currentDepth: depth },
      });
      safePublish(destination, body);
    },
    [safePublish, roomId],
  );

  const handleResult = useCallback(
    (result: DrillDownResult) => {
      if (isLocalEnded) return;
      setIsLocalEnded(true);

      const destination = `/app/room/${roomId}`;
      const body = JSON.stringify({
        eventType: "DRILL_DOWN_FINISH",
        payload: {
          finalDepth: result.finalDepth,
        },
      });
      safePublish(destination, body);

      // DEV: 소켓 없으면 mock END 1초 후 주입
      if (import.meta.env.DEV && !socket?.connected) {
        window.setTimeout(() => {
          setEndResult({
            rankings: [
              {
                userId: 1,
                nickname: myNickname,
                finalDepth: result.finalDepth,
                rank: 1,
                score: result.score,
              },
            ],
            endedAt: Date.now(),
          });
        }, 1000);
      }
    },
    [isLocalEnded, safePublish, roomId, socket, myNickname],
  );

  const handleFinalBoardComplete = useCallback(() => {
    if (!endResult || onEndSentRef.current) return;
    onEndSentRef.current = true;
    const myRow = endResult.rankings.find((r) => r.nickname === myNickname);
    onEnd(myRow?.score ?? 0);
  }, [endResult, myNickname, onEnd]);

  useEffect(() => {
    if (seed === null || endResult) return;
    const timeout = setTimeout(() => {
      if (onEndSentRef.current) return;
      console.warn(
        "[DrillDownApp] BE END not received within safety window, forcing onEnd",
      );
      onEndSentRef.current = true;
      onEnd(0);
    }, SAFETY_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [seed, endResult, onEnd]);

  return (
    <div style={containerStyle}>
      {seed === null || !matchInfo ? (
        <WaitingView />
      ) : !flowStarted ? (
        <WaitingForOthers />
      ) : !introDone && introEndAt !== null ? (
        <IntroOverlay
          title="드릴 다운"
          lines={[
            "60초 안에 가장 깊이 굴착하세요.",
            "A / D 로 좌우 이동, S 로 굴착.",
            "단단한 띠는 우회하고, 폭탄을 활용하세요.",
          ]}
          serverStartAt={introEndAt}
        />
      ) : endResult ? (
        <FinalResultBoard
          rankings={endResult.rankings}
          myNickname={myNickname}
          onComplete={handleFinalBoardComplete}
        />
      ) : isLocalEnded ? (
        <WaitingForOthersView lastEvent={lastEvent} />
      ) : (
        <>
          <DrillDown
            key={seed}
            seed={seed}
            myNickname={myNickname}
            onResult={handleResult}
            onProgress={handleProgress}
            gameStartsAtAbsolute={introEndAt ?? undefined}
            liveRanking={liveRanking}
          />
          {lastEvent && <FinishedToast event={lastEvent} />}
        </>
      )}
    </div>
  );
}

// ============================================================
//  Layout
// ============================================================

const containerStyle: React.CSSProperties = {
  position: "relative",
  width: "100%",
  height: "100%",
  background: "#0a0506",
  overflow: "hidden",
  containerType: "size",
};

// ============================================================
//  Sub views
// ============================================================

function WaitingView(): ReactElement {
  return (
    <div style={overlayStyle}>
      <div style={{ fontSize: 18, opacity: 0.85 }}>게임 시작 신호 대기 중…</div>
    </div>
  );
}

function IntroOverlay({
  title,
  lines,
  serverStartAt,
}: {
  title: string;
  lines: string[];
  serverStartAt: number;
}): ReactElement {
  const [remainingSec, setRemainingSec] = useState(() =>
    Math.max(0, Math.ceil((serverStartAt - Date.now()) / 1000)),
  );
  useEffect(() => {
    const interval = setInterval(() => {
      const r = Math.max(0, Math.ceil((serverStartAt - Date.now()) / 1000));
      setRemainingSec(r);
    }, 100);
    return () => clearInterval(interval);
  }, [serverStartAt]);

  return (
    <div className="dd-intro-stage">
      <div className="dd-intro-bg" />
      <div className="dd-intro-panel">
        <div className="dd-intro-eyebrow">⛏ MISSION BRIEFING</div>
        <h1 className="dd-intro-title">{title}</h1>
        <div className="dd-intro-divider" />
        <ul className="dd-intro-lines">
          {lines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
        <div className="dd-intro-footer">
          <span className="dd-intro-count-num">{remainingSec}</span>
          <span className="dd-intro-count-unit">초 후 작전 개시</span>
        </div>
      </div>
    </div>
  );
}

function FinalResultBoard({
  rankings,
  myNickname,
  onComplete,
}: {
  rankings: DrillDownEndPayload["rankings"];
  myNickname: string;
  onComplete: () => void;
}): ReactElement {
  const HOLD_MS = 7000;
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(HOLD_MS / 1000));
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const completedAt = Date.now() + HOLD_MS;
    const tick = setInterval(() => {
      const remain = Math.max(0, completedAt - Date.now());
      setSecondsLeft(Math.ceil(remain / 1000));
    }, 250);
    const timer = setTimeout(() => onCompleteRef.current?.(), HOLD_MS);
    return () => {
      clearInterval(tick);
      clearTimeout(timer);
    };
  }, []);

  const myRow = rankings.find((r) => r.nickname === myNickname);

  return (
    <div className="dd-intro-stage">
      <div className="dd-intro-bg" />
      <div className="dd-result-panel">
        <div className="dd-result-eyebrow">▣ 굴착 종료</div>
        <h1 className="dd-intro-title">발굴 결과</h1>
        {myRow ? (
          <div className="dd-result-self">
            <span className="dd-result-self-rank">{myRow.rank}위</span>
            <span className="dd-result-self-time">{myRow.finalDepth}m 도달</span>
          </div>
        ) : null}
        <div className="dd-intro-divider" />
        <ol className="dd-result-list">
          {(() => {
            // top5 + 본인 row (6위 이하일 때만 본인 추가) — 다른 게임 패턴과 통일.
            const myRank = myRow?.rank ?? 0;
            const meInTop5 = myRank > 0 && myRank <= 5;
            const top5 = rankings.slice(0, 5);
            const showSelfRow = !meInTop5 && myRow !== undefined;
            const renderRow = (
              r: (typeof rankings)[number],
              key: string,
            ) => {
              const isMe = r.nickname === myNickname;
              return (
                <li
                  key={key}
                  className={`dd-result-row ${isMe ? "is-me" : ""}`}
                >
                  <span className="dd-result-rank">{r.rank}</span>
                  <span className="dd-result-name">{r.nickname}</span>
                  <span className="dd-result-time">{r.finalDepth}m</span>
                </li>
              );
            };
            return (
              <>
                {top5.map((r) => renderRow(r, `top-${r.userId}`))}
                {showSelfRow && myRow && (
                  <>
                    <li className="dd-result-divider-row">
                      <span>···</span>
                    </li>
                    {renderRow(myRow, `self-${myRow.userId}`)}
                  </>
                )}
              </>
            );
          })()}
        </ol>
        <div className="dd-intro-footer">
          <span className="dd-intro-count-num">{secondsLeft}</span>
          <span className="dd-intro-count-unit">누적 점수 산출 중...</span>
        </div>
      </div>
    </div>
  );
}

function WaitingForOthersView({
  lastEvent,
}: {
  lastEvent: DrillDownUpdatePayload | null;
}): ReactElement {
  const finishedText = lastEvent
    ? `${lastEvent.finishedCount} / ${lastEvent.totalCount}명 종료`
    : null;
  return (
    <div style={overlayStyle}>
      <div style={{ fontSize: 22, marginBottom: 12, fontWeight: 600 }}>
        다른 플레이어를 기다리는 중…
      </div>
      {finishedText && (
        <div style={{ fontSize: 14, opacity: 0.7 }}>{finishedText}</div>
      )}
    </div>
  );
}

function FinishedToast({
  event,
}: {
  event: DrillDownUpdatePayload;
}): ReactElement {
  return (
    <div
      style={{
        position: "absolute",
        top: 60,
        left: "50%",
        transform: "translateX(-50%)",
        background: "rgba(0, 0, 0, 0.6)",
        padding: "6px 16px",
        borderRadius: 6,
        fontSize: 14,
        color: "#ffd166",
        zIndex: 30,
      }}
    >
      {event.nickname} 굴착 종료 ({event.finalDepth}m)
    </div>
  );
}

const overlayStyle: React.CSSProperties = {
  width: "100%",
  height: "100%",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  color: "#ffffff",
  fontFamily: "Pretendard, sans-serif",
  background: "#0a0a0a",
  padding: "4cqw",
  boxSizing: "border-box",
};
