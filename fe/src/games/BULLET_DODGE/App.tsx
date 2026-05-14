import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
} from "react";
import type { Client } from "@stomp/stompjs";
import { BulletDodge } from "./BulletDodge";
import WaitingForOthers from "../../components/WaitingForOthers";
import {
  useMinigameSync,
  useScheduledFlowStart,
  useServerClock,
  type MinigameStartCommon,
} from "../../lib/minigameSync";
import type { BulletDodgeResult } from "./core/types";
import type { RankEntry } from "../../types/game";
import "./BulletDodgeApp.css";

/**
 * BulletDodge 통합 셸 어댑터.
 *
 * [흐름]
 *   1. 마운트 → useMinigameSync (buffer consume + ROOM/PRIVATE 구독 + READY publish)
 *   2. BULLET_DODGE_START 수신/consume → seed/serverStartAt 추출
 *   3. serverStartAt까지 IntroOverlay 노출 (게임 설명, ~5초)
 *   4. serverStartAt 도달 → BulletDodge 마운트 (자체 카운트다운 3-2-1 후 60초 플레이)
 *   5. 로컬 게임 종료(사망/클리어) → DEATH/CLEAR publish + WaitingForOthersView 노출
 *   6. BULLET_DODGE_END 수신 → 결과 추출 → onEnd로 fe Shell에 알림
 *
 * [안전망]
 *   - publish 큐: 백그라운드 끊김에도 재연결 시 자동 flush
 *   - BE END 안 오면 75초 후 강제 onEnd (BE schedule 68초 + 7초 여유)
 *
 * [BE 프로토콜]
 *   서버→클라: BULLET_DODGE_START / BULLET_DODGE_UPDATE / BULLET_DODGE_END
 *   클라→서버: BULLET_DODGE_READY / BULLET_DODGE_DEATH / BULLET_DODGE_CLEAR
 */

/** BE 종료 스케줄(대기 12 + 카운트다운 3 + 게임 60 = 75초)에 여유 */
const SAFETY_TIMEOUT_MS = 85_000;

/** scheduledStartAt 도달 후 IntroOverlay 노출 시간 (게임 설명 읽고 카운트다운). */
const INTRO_DURATION_MS = 5_000;

interface AppProps {
  roomId: string;
  myNickname: string;
  socket: Client;
  // GameModuleProps와 일치 — finalRanking 전달 시 GamePage minigame-result phase에서 게임 자체 ranking 노출.
  onEnd: (score: number, finalRanking?: RankEntry[]) => void;
}

interface BulletDodgeMatchInfo extends MinigameStartCommon {
  seed: number;
  gameDurationSec: number;
  phaseDurationSec: number;
}

// 필수 필드 누락 시 null 반환 — BE가 표준 스키마로 보냄을 전제.
function normalizeBulletStart(raw: unknown): BulletDodgeMatchInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const matchId = typeof r.matchId === "string" ? r.matchId : null;
  const serverNow = typeof r.serverNow === "number" ? r.serverNow : null;
  const scheduledStartAt =
    typeof r.scheduledStartAt === "number" ? r.scheduledStartAt : null;
  const seed = typeof r.seed === "number" ? r.seed : null;
  const gameDurationSec =
    typeof r.gameDurationSec === "number" ? r.gameDurationSec : null;
  const phaseDurationSec =
    typeof r.phaseDurationSec === "number" ? r.phaseDurationSec : null;
  if (
    matchId == null ||
    serverNow == null ||
    scheduledStartAt == null ||
    seed == null ||
    gameDurationSec == null ||
    phaseDurationSec == null
  ) {
    return null;
  }
  return {
    matchId,
    serverNow,
    scheduledStartAt,
    seed,
    gameDurationSec,
    phaseDurationSec,
  };
}

export default function App({
  roomId,
  socket,
  myNickname,
  onEnd,
}: AppProps): ReactElement {
  // introDone은 derived state — 매 렌더 introEndAt + 현재 시각으로 직접 계산.
  // useState로 두면 새로고침 재합류 시 false→true 전환 사이에 IntroOverlay가 1프레임 깜빡임.
  // 시간 흘러서 introEndAt 도달했을 때 자동 재렌더 트리거용으로 setter만 보관.
  const [, setIntroTick] = useState(0);
  const [endResult, setEndResult] = useState<BulletDodgeEndPayload | null>(
    null,
  );
  const [lastEvent, setLastEvent] = useState<BulletDodgeUpdatePayload | null>(
    null,
  );
  const [isLocalEnded, setIsLocalEnded] = useState(false);

  const onEndSentRef = useRef(false);
  const pendingPublishRef = useRef<
    Array<{ destination: string; body: string }>
  >([]);

  // 큐에 쌓인 publish를 socket.connected일 때 일괄 flush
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
          console.warn("[BulletDodgeApp] retry publish failed, re-queue:", err);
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
          console.warn("[BulletDodgeApp] publish failed, queueing:", err);
        }
      } else {
        console.warn(
          "[BulletDodgeApp] socket disconnected, queueing:",
          destination,
        );
      }
      pendingPublishRef.current.push({ destination, body });
    },
    [socket],
  );

  // 공용 START/READY 라이프사이클: buffer consume + ROOM/PRIVATE 구독 + READY publish.
  // UPDATE/END는 같은 채널을 타고 오므로 extraEvents에서 분기 처리.
  const matchInfoFromSync = useMinigameSync<BulletDodgeMatchInfo>({
    startEvent: "BULLET_DODGE_START",
    socket,
    roomId,
    normalize: normalizeBulletStart,
    extraEvents: {
      BULLET_DODGE_UPDATE: (p) => setLastEvent(p as BulletDodgeUpdatePayload),
      BULLET_DODGE_END: (p) => setEndResult(p as BulletDodgeEndPayload),
    },
  });

  // DEV: 소켓이 없으면 BE의 BULLET_DODGE_START 응답이 없으므로 mock matchInfo 주입.
  const [devMatchInfo, setDevMatchInfo] = useState<BulletDodgeMatchInfo | null>(
    null,
  );
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (socket?.connected) return;
    if (matchInfoFromSync || devMatchInfo) return;
    const now = Date.now();
    setDevMatchInfo({
      matchId: "dev-bullet",
      serverNow: now,
      scheduledStartAt: now + 2000,
      seed: 12345,
      gameDurationSec: 60,
      phaseDurationSec: 10,
    });
  }, [socket, matchInfoFromSync, devMatchInfo]);

  const matchInfo = matchInfoFromSync ?? devMatchInfo;
  const seed = matchInfo?.seed ?? null;

  // scheduledStartAt까지 대기 — 모든 클라이언트 동시 시퀀스 시작 보장.
  const flowStarted = useScheduledFlowStart(matchInfo);

  // BE serverNow 기반 wall-clock 보정 — FE 시계 skew로 인한 시작/종료 어긋남 방지.
  const { getServerTime } = useServerClock(matchInfo);

  // 인트로 끝 시각: scheduledStartAt + INTRO_DURATION_MS (모든 클라이언트 동일).
  const introEndAt = matchInfo
    ? matchInfo.scheduledStartAt + INTRO_DURATION_MS
    : null;

  // introDone — derived state. 매 렌더 introEndAt vs 현재 시각으로 직접 계산하므로
  // 새로고침 재합류 시 false→true 전환 사이의 IntroOverlay 깜빡임 없음.
  // BE 시각 기준으로 비교해서 모든 클라가 동일 시점에 인트로 종료.
  const introDone = introEndAt !== null && getServerTime() >= introEndAt;

  // 새 매치 도착 시 per-round 상태 리셋
  useEffect(() => {
    if (!matchInfo) return;
    setEndResult(null);
    setLastEvent(null);
    setIsLocalEnded(false);
    onEndSentRef.current = false;
  }, [matchInfo?.matchId]);

  // 인트로 끝나는 시각에 강제 재렌더 — derived introDone이 false→true로 자연 전환되도록.
  useEffect(() => {
    if (!flowStarted || introEndAt === null || introDone) return;
    const remaining = introEndAt - getServerTime();
    if (remaining <= 0) return;
    const t = setTimeout(() => setIntroTick((x) => x + 1), remaining);
    return () => clearTimeout(t);
  }, [flowStarted, introEndAt, introDone, getServerTime]);

  // 로컬 게임 종료(사망/클리어) — DEATH/CLEAR 송신 + WaitingForOthersView 노출
  const handleResult = useCallback(
    (result: BulletDodgeResult) => {
      if (isLocalEnded) return;
      setIsLocalEnded(true);

      const destination = `/app/room/${roomId}`;
      const body = result.cleared
        ? JSON.stringify({ eventType: "BULLET_DODGE_CLEAR", payload: {} })
        : JSON.stringify({
            eventType: "BULLET_DODGE_DEATH",
            payload: { survivalTimeSec: result.survivalTimeSec },
          });
      safePublish(destination, body);

      // DEV: 소켓이 없으면 BE BULLET_DODGE_END가 안 오므로 mock endResult 1초 후 주입.
      // FinalResultBoard 흐름 검증 가능. 운영에서는 socket.connected라 이 분기 미발화.
      if (import.meta.env.DEV && !socket?.connected) {
        const survivalSec = result.survivalTimeSec;
        window.setTimeout(() => {
          setEndResult({
            rankings: [
              {
                userId: 1,
                nickname: myNickname,
                survivalTimeSec: survivalSec,
                rank: 1,
                score: 1,
                cleared: result.cleared,
              },
            ],
            endedAt: Date.now(),
          });
        }, 1000);
      }
    },
    [isLocalEnded, safePublish, roomId, socket, myNickname],
  );

  // BE END 수신 시 onEnd는 즉시 호출하지 않고 FinalResultBoard가 7초간 노출된 뒤 호출.
  // FinalResultBoard의 onComplete 콜백이 발화시키므로 finalRanking은 GamePage에 안 넘긴다 —
  // GamePage minigame-result phase 거치지 않고 곧장 loading phase로 진입해 BE의
  // GAME_INTERMEDIATE_RANK / GAME_END 대기. (게임 자체 결과는 FinalResultBoard에서 표시 완료)
  const handleFinalBoardComplete = useCallback(() => {
    if (!endResult || onEndSentRef.current) return;
    onEndSentRef.current = true;
    const myRow = endResult.rankings.find((r) => r.nickname === myNickname);
    onEnd(myRow?.score ?? 0);
  }, [endResult, myNickname, onEnd]);

  // 안전망: BE END가 75초 내에 안 오면 강제로 onEnd.
  // endResult가 도착하면 overlay가 종료를 처리하므로 안전망은 정지.
  useEffect(() => {
    if (seed === null || endResult) return;
    const timeout = setTimeout(() => {
      if (onEndSentRef.current) return;
      console.warn(
        "[BulletDodgeApp] BE END not received within safety window, forcing onEnd",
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
          title="탄막 피하기"
          lines={[
            "사방에서 날아오는 총알을 피해",
            "60초간 살아남으면 클리어!",
            "10초마다 탄막이 거세집니다.",
            "⬅ ➡ ⬆ ⬇ 화살표로 이동",
          ]}
          serverStartAt={introEndAt}
          getServerTime={getServerTime}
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
          <BulletDodge
            key={seed}
            seed={seed}
            onResult={handleResult}
            gameStartsAtAbsolute={introEndAt ?? undefined}
            getServerTime={getServerTime}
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
  background: "#0c0905",
  overflow: "hidden",
  containerType: "size",
};

// ============================================================
//  서브 뷰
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
  getServerTime,
}: {
  title: string;
  lines: string[];
  serverStartAt: number;
  getServerTime?: () => number;
}): ReactElement {
  // BE 시각 기준 — FE 시계 skew로 인해 introDone(getServerTime 기준)과 카운트다운(Date.now)이
  // 어긋나 0초로 표시되는 버그 방지.
  const nowFn = getServerTime ?? Date.now;
  const [remainingSec, setRemainingSec] = useState(() =>
    Math.max(0, Math.ceil((serverStartAt - nowFn()) / 1000)),
  );
  useEffect(() => {
    const interval = setInterval(() => {
      const r = Math.max(0, Math.ceil((serverStartAt - nowFn()) / 1000));
      setRemainingSec(r);
    }, 100);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverStartAt]);

  return (
    <div className="bd-intro-stage">
      <div className="bd-intro-bg" />
      <div className="bd-intro-panel">
        <div className="bd-intro-eyebrow">⚠ MISSION BRIEFING</div>
        <h1 className="bd-intro-title">{title}</h1>
        <div className="bd-intro-divider" />
        <ul className="bd-intro-lines">
          {lines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
        <div className="bd-intro-footer">
          <span className="bd-intro-count-num">{remainingSec}</span>
          <span className="bd-intro-count-unit">초 후 작전 개시</span>
        </div>
      </div>
    </div>
  );
}

/**
 * 게임 자체 최종 결과 보드 — IntroOverlay와 동일한 우주 작전 브리핑 톤(노란 #ffd166).
 * BE BULLET_DODGE_END 도착 시 7초간 노출 후 onComplete → fe Shell의 onEnd 호출.
 */
function FinalResultBoard({
  rankings,
  myNickname,
  onComplete,
}: {
  rankings: BulletDodgeEndPayload["rankings"];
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
  const myCleared = myRow?.cleared ?? false;
  const headerLabel = myCleared ? "✓ 미션 성공" : "✗ 미션 실패";
  const headerColor = myCleared ? "#7be37b" : "#ff6b6b";
  const titleText = myCleared ? "생존" : "탈락";

  return (
    <div className="bd-intro-stage">
      <div className="bd-intro-bg" />
      <div className="bd-result-panel">
        <div className="bd-result-eyebrow" style={{ color: headerColor }}>
          {headerLabel}
        </div>
        <h1 className="bd-intro-title">{titleText}</h1>
        {myRow ? (
          <div className="bd-result-self">
            <span className="bd-result-self-rank">{myRow.rank}위</span>
            <span className="bd-result-self-time">
              {myRow.survivalTimeSec.toFixed(1)}초 생존
            </span>
          </div>
        ) : null}
        <div className="bd-intro-divider" />
        {/* 상위 5명만 표시 — 100명 방에서 스크롤 부담 없게. 본인이 6등 이상이어도 위쪽 myRow 영역에서 자신의 결과 확인 가능. */}
        <ol className="bd-result-list">
          {rankings.slice(0, 5).map((r) => {
            const isMe = r.nickname === myNickname;
            return (
              <li
                key={r.userId}
                className={`bd-result-row ${isMe ? "is-me" : ""}`}
              >
                <span className="bd-result-rank">{r.rank}</span>
                <span className="bd-result-name">{r.nickname}</span>
                <span className="bd-result-time">
                  {r.survivalTimeSec.toFixed(1)}초
                </span>
                <span
                  className="bd-result-status"
                  style={{ color: r.cleared ? "#7be37b" : "#ff6b6b" }}
                >
                  {r.cleared ? "클리어" : "탈락"}
                </span>
              </li>
            );
          })}
        </ol>
        <div className="bd-intro-footer">
          <span className="bd-intro-count-num">{secondsLeft}</span>
          <span className="bd-intro-count-unit">누적 점수 산출 중...</span>
        </div>
      </div>
    </div>
  );
}

function WaitingForOthersView({
  lastEvent,
}: {
  lastEvent: BulletDodgeUpdatePayload | null;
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
  event: BulletDodgeUpdatePayload;
}): ReactElement {
  const text = event.cleared
    ? `${event.nickname} 클리어!`
    : `${event.nickname} 탈락 (${event.survivalTimeSec.toFixed(1)}s)`;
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
        color: event.cleared ? "#00ffcc" : "#ff6b6b",
        zIndex: 30,
      }}
    >
      {text}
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

// ============================================================
//  Payload 타입 (BE PROTOCOL.md와 1:1 매칭)
// ============================================================

// BulletDodgeStartPayload는 normalizeBulletStart로 흡수됨 (BulletDodgeMatchInfo 참고).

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
