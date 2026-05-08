import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
} from "react";
import type { Client } from "@stomp/stompjs";
import { WordMemoryGame } from "./WordMemoryGame";
import WaitingForOthers from "../../components/WaitingForOthers";
import {
  useMinigameSync,
  useScheduledFlowStart,
  useServerClock,
  type MinigameStartCommon,
} from "../../lib/minigameSync";
import type { RankEntry } from "../../types/game";
import { RUIN_BACKGROUND_URL } from "./assets/cdn";
import "./WordMemoryGame.css";

/**
 * WordMemory 통합 셸 어댑터.
 *
 * [흐름]
 *   1. 마운트 → STOMP 구독, 3.5초 후 WORD_MEMORY_JOIN 송신
 *      (BE.start()이 GAME_LOAD 후 3초 뒤 실행되므로 그 전에 JOIN 보내면 sessions 비어 무시됨)
 *   2. WORD_MEMORY_START 수신 → 단어/serverStartAt(인트로 5초 후 미래) 추출
 *   3. serverStartAt까지 IntroOverlay 노출 (게임 설명, ~5초)
 *   4. serverStartAt 도달 → WordMemoryGame 마운트 (MEMORIZE 30초 → INPUT 60초)
 *   5. 90초 입력 완료 → WORD_MEMORY_SUBMIT publish + WaitingForOthersView 노출
 *   6. WORD_MEMORY_END 수신 → 결과 추출 → onEnd로 fe Shell에 알림
 *
 * [안전망]
 *   - publish 큐 — 백그라운드 끊김에도 재연결 후 자동 flush
 *   - BE END 안 오면 105초 후 강제 onEnd (BE schedule 인트로 5 + 게임 90 = 95초 + 10초 여유)
 *
 * [BE 프로토콜]
 *   서버→클라: WORD_MEMORY_START / WORD_MEMORY_LEADERBOARD / WORD_MEMORY_END
 *   클라→서버: WORD_MEMORY_JOIN / WORD_MEMORY_PROGRESS / WORD_MEMORY_SUBMIT
 */

/** BE 종료 스케줄(대기 12 + MEMORIZE 30 + INPUT 60 = 102초)에 여유 */
const SAFETY_TIMEOUT_MS = 110_000;

/** scheduledStartAt 도달 후 IntroOverlay 노출 시간 (안내문 읽고 카운트다운). */
const INTRO_DURATION_MS = 5_000;

interface AppProps {
  roomId: string;
  myNickname: string;
  socket: Client;
  // GameModuleProps와 일치 — finalRanking 전달 시 GamePage minigame-result phase에서 게임 자체 ranking 노출.
  onEnd: (score: number, finalRanking?: RankEntry[]) => void;
}

interface WordMemoryMatchInfo extends MinigameStartCommon {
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

// BE LeaderboardBroadcaster가 500ms마다 PRIVATE 채널로 푸시하는 개인화 랭킹 스냅샷.
// 100명 방에서 전체 랭킹을 매 틱 뿌리는 건 비효율이라 leader + 본인 주변(neighbors)만 받음.
// 정합 BE 타입: be/.../wordmemory/dto/outbound/LeaderboardSnapshot.java
export interface LeaderboardEntry {
  userId: string;
  nickname: string;
  score: number;
  rank: number;
  isMe: boolean;
}
export interface LeaderboardSnapshot {
  leader: LeaderboardEntry;
  neighbors: LeaderboardEntry[];
  myRank: number;
  totalPlayers: number;
  serverTime: number;
}

// 필수 필드 누락 시 null 반환 — BE가 표준 스키마로 보냄을 전제.
function normalizeWordStart(raw: unknown): WordMemoryMatchInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const matchId = typeof r.matchId === "string" ? r.matchId : null;
  const serverNow = typeof r.serverNow === "number" ? r.serverNow : null;
  const scheduledStartAt =
    typeof r.scheduledStartAt === "number" ? r.scheduledStartAt : null;
  const memorizeDurationSec =
    typeof r.memorizeDurationSec === "number" ? r.memorizeDurationSec : null;
  const inputDurationSec =
    typeof r.inputDurationSec === "number" ? r.inputDurationSec : null;
  const words = Array.isArray(r.words) ? (r.words as string[]) : null;
  if (
    matchId == null ||
    serverNow == null ||
    scheduledStartAt == null ||
    memorizeDurationSec == null ||
    inputDurationSec == null ||
    words == null
  ) {
    return null;
  }
  return {
    matchId,
    serverNow,
    scheduledStartAt,
    memorizeDurationSec,
    inputDurationSec,
    words,
  };
}

export default function App({
  roomId,
  socket,
  myNickname,
  onEnd,
}: AppProps): ReactElement {
  const [introDone, setIntroDone] = useState(false);
  const [endResult, setEndResult] = useState<WordMemoryEndPayload | null>(null);
  const [isLocalEnded, setIsLocalEnded] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardSnapshot | null>(null);

  const lastScoreRef = useRef(0);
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
          console.warn("[WordMemoryApp] retry publish failed, re-queue:", err);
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
          console.warn("[WordMemoryApp] publish failed, queueing:", err);
        }
      } else {
        console.warn(
          "[WordMemoryApp] socket disconnected, queueing:",
          destination,
        );
      }
      pendingPublishRef.current.push({ destination, body });
    },
    [socket],
  );

  // 공용 START 라이프사이클: buffer consume + ROOM/PRIVATE 구독.
  // WORD_MEMORY는 per-user 단어 셔플이 필요한 특수 케이스라 PRIVATE-on-JOIN 패턴을 유지함.
  // BE는 WORD_MEMORY_JOIN 받고 사용자별로 다른 단어 순서로 PRIVATE 응답.
  const matchInfoFromSync = useMinigameSync<WordMemoryMatchInfo>({
    startEvent: "WORD_MEMORY_START",
    socket,
    roomId,
    normalize: normalizeWordStart,
    extraEvents: {
      WORD_MEMORY_END: (p) => setEndResult(p as WordMemoryEndPayload),
      // 500ms마다 BE LeaderboardBroadcaster가 PRIVATE 채널로 푸시하는 개인화 랭킹.
      WORD_MEMORY_LEADERBOARD: (p) => setLeaderboard(p as LeaderboardSnapshot),
    },
  });

  // DEV: 소켓이 없으면 BE의 WORD_MEMORY_START 응답이 없으므로 mock matchInfo 주입.
  const [devMatchInfo, setDevMatchInfo] = useState<WordMemoryMatchInfo | null>(
    null,
  );
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (socket?.connected) return;
    if (matchInfoFromSync || devMatchInfo) return;
    const now = Date.now();
    setDevMatchInfo({
      matchId: "dev-word",
      serverNow: now,
      scheduledStartAt: now + 2000,
      memorizeDurationSec: 30,
      inputDurationSec: 60,
      words: [
        "우주",
        "별",
        "은하",
        "행성",
        "위성",
        "혜성",
        "소행성",
        "블랙홀",
        "성운",
        "태양",
        "달",
        "지구",
        "화성",
        "목성",
        "토성",
        "천왕성",
        "해왕성",
        "명왕성",
        "유성",
        "운석",
        "광년",
        "중력",
        "암흑물질",
        "빅뱅",
        "우주선",
        "로켓",
        "인공위성",
        "천문대",
        "망원경",
        "우주복",
      ],
    });
  }, [socket, matchInfoFromSync, devMatchInfo]);

  const matchInfo = matchInfoFromSync ?? devMatchInfo;

  // scheduledStartAt까지 대기 — 도달 후 IntroOverlay 시퀀스 시작.
  const flowStarted = useScheduledFlowStart(matchInfo);

  // BE serverNow 기반 wall-clock 보정 — FE 시계 skew로 인한 시작/종료 어긋남 방지.
  const { getServerTime } = useServerClock(matchInfo);

  // 인트로 끝 시각: scheduledStartAt + INTRO_DURATION_MS (모든 클라이언트 동일).
  const introEndAt = matchInfo
    ? matchInfo.scheduledStartAt + INTRO_DURATION_MS
    : null;

  // WORD_MEMORY는 PRIVATE-on-JOIN 모델 (per-user 셔플된 단어를 받기 위해).
  // mount 시 한 번 JOIN을 publish해야 BE가 해당 사용자의 단어를 PRIVATE으로 응답.
  useEffect(() => {
    if (!socket || !roomId) return;
    safePublish(
      `/app/room/${roomId}`,
      JSON.stringify({ eventType: "WORD_MEMORY_JOIN", payload: null }),
    );
  }, [socket, roomId, safePublish]);

  // 새 매치 도착 시 per-round 상태 리셋

  useEffect(() => {
    if (!matchInfo) return;
    setIntroDone(false);
    setEndResult(null);
    setIsLocalEnded(false);
    setLeaderboard(null);
    onEndSentRef.current = false;
  }, [matchInfo?.matchId]);

  const handleProgress = useCallback(
    (progress: { score: number }) => {
      lastScoreRef.current = progress.score;
      safePublish(
        `/app/room/${roomId}`,
        JSON.stringify({
          eventType: "WORD_MEMORY_PROGRESS",
          payload: { score: progress.score },
        }),
      );
    },
    [safePublish, roomId],
  );

  // 90초 입력 완료 → SUBMIT 송신 + 다른 플레이어 기다리기
  const handleComplete = useCallback(
    (result: { score: number; detail: string; correctWords: string[] }) => {
      if (isLocalEnded) return;
      setIsLocalEnded(true);
      lastScoreRef.current = result.score;
      safePublish(
        `/app/room/${roomId}`,
        JSON.stringify({
          eventType: "WORD_MEMORY_SUBMIT",
          payload: { correctWords: result.correctWords },
        }),
      );

      // DEV: 소켓이 없으면 BE WORD_MEMORY_END가 안 오므로 mock endResult 1초 후 주입.
      // FinalResultBoard 흐름 검증 가능. 운영에서는 socket.connected라 이 분기 미발화.
      if (import.meta.env.DEV && !socket?.connected) {
        const score = result.score;
        const detail = result.detail;
        window.setTimeout(() => {
          setEndResult({
            rankings: [
              {
                userId: "1",
                nickname: myNickname,
                score,
                rank: 1,
                detail,
              },
            ],
            endedAt: Date.now(),
          });
        }, 1000);
      }
    },
    [isLocalEnded, safePublish, roomId, socket, myNickname],
  );

  // 인트로 타이머: scheduledStartAt + INTRO_DURATION 도달 시 introDone=true.
  // flowStarted=false면 아직 대기 중이라 setup 안 함.
  // BE 시각 기준(getServerTime)으로 비교 — 모든 클라이언트가 동일 시점 인트로 종료.
  useEffect(() => {
    if (!flowStarted || introEndAt === null || introDone) return;
    const remaining = introEndAt - getServerTime();
    if (remaining <= 0) {
      setIntroDone(true);
      return;
    }
    const t = setTimeout(() => setIntroDone(true), remaining);
    return () => clearTimeout(t);
  }, [flowStarted, introEndAt, introDone, getServerTime]);

  // BE END 수신 시 onEnd는 즉시 호출하지 않고 FinalResultBoard가 7초간 노출된 뒤 호출.
  // FinalResultBoard의 onComplete 콜백이 발화시키므로 finalRanking은 GamePage에 안 넘긴다 —
  // GamePage minigame-result phase 거치지 않고 곧장 loading phase로 진입해 BE의
  // GAME_INTERMEDIATE_RANK / GAME_END 대기. (게임 자체 결과는 FinalResultBoard에서 표시 완료)
  const handleFinalBoardComplete = useCallback(() => {
    if (!endResult || onEndSentRef.current) return;
    onEndSentRef.current = true;
    const myRow = endResult.rankings.find((r) => r.nickname === myNickname);
    onEnd(myRow?.score ?? lastScoreRef.current);
  }, [endResult, myNickname, onEnd]);

  // 안전망: BE END가 110초 내에 안 오면 강제로 onEnd.
  // endResult가 도착하면 overlay가 종료를 처리하므로 안전망은 정지.
  useEffect(() => {
    if (!matchInfo || endResult) return;
    const timeout = setTimeout(() => {
      if (onEndSentRef.current) return;
      console.warn(
        "[WordMemoryApp] BE END not received within safety window, forcing onEnd",
      );
      onEndSentRef.current = true;
      onEnd(lastScoreRef.current);
    }, SAFETY_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [matchInfo, endResult, onEnd]);

  return (
    <div style={containerStyle}>
      {!matchInfo ? (
        <WaitingView />
      ) : !flowStarted ? (
        <WaitingForOthers />
      ) : !introDone && introEndAt !== null ? (
        <IntroOverlay
          title="단어 외우기"
          lines={[
            "비석에 새겨진 30개의 단어를",
            "30초 동안 외우세요.",
            "비석이 무너진 후 60초 동안",
            "기억나는 단어를 양피지에 적으면 됩니다.",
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
        <WaitingForOthersView score={lastScoreRef.current} />
      ) : (
        <WordMemoryGame
          key={matchInfo.scheduledStartAt}
          config={{
            // serverStartAt = MEMORIZE phase 시작 절대시각 = 인트로 끝 = scheduledStartAt + INTRO_DURATION_MS.
            // 늦게 mount돼도 useServerSyncedTimer가 wall-clock 기준으로 elapsed 계산해서
            // 모든 클라이언트가 동일 시점에 phase 전환됨.
            serverStartAt: introEndAt ?? matchInfo.scheduledStartAt,
            payload: { words: matchInfo.words },
          }}
          leaderboard={leaderboard}
          onReady={() => {
            /* no-op */
          }}
          onProgress={handleProgress}
          onComplete={handleComplete}
          getServerTime={getServerTime}
        />
      )}
    </div>
  );
}

// ============================================================
//  Layout — GamePage shell이 이미 16:9 박스를 제공하므로 100%×100% 채움.
//  containerType:size로 자식이 cqw/cqh 단위 사용 가능.
// ============================================================

const containerStyle: React.CSSProperties = {
  position: "relative",
  width: "100%",
  height: "100%",
  background: "#0a0a0a",
  overflow: "hidden",
  containerType: "size",
};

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
    <div className="wm-intro-stage">
      <div
        className="wm-intro-bg"
        style={{ backgroundImage: `url(${RUIN_BACKGROUND_URL})` }}
      />
      <div className="wm-intro-panel">
        <div className="wm-intro-eyebrow">고대 비석의 시험</div>
        <h1 className="wm-intro-title">{title}</h1>
        <div className="wm-intro-divider">
          <span className="wm-intro-divider-mark">✦ ✦ ✦</span>
        </div>
        <ul className="wm-intro-lines">
          {lines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
        <div className="wm-intro-footer">
          <span className="wm-intro-count-num">{remainingSec}</span>
          <span className="wm-intro-count-unit">초 후 시작</span>
        </div>
      </div>
    </div>
  );
}

/**
 * 게임 자체 최종 결과 보드 — IntroOverlay와 동일한 양피지 + 고대 비석 톤.
 * BE WORD_MEMORY_END 도착 시 7초간 노출 후 onComplete → fe Shell의 onEnd 호출.
 */
function FinalResultBoard({
  rankings,
  myNickname,
  onComplete,
}: {
  rankings: WordMemoryEndPayload["rankings"];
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
    <div className="wm-intro-stage">
      <div
        className="wm-intro-bg"
        style={{ backgroundImage: `url(${RUIN_BACKGROUND_URL})` }}
      />
      <div className="wm-result-panel">
        <div className="wm-intro-eyebrow">고대 비석의 결과</div>
        <h1 className="wm-intro-title">시험 종료</h1>
        <div className="wm-intro-divider">
          <span className="wm-intro-divider-mark">✦ ✦ ✦</span>
        </div>
        {myRow ? (
          <div className="wm-result-self">
            <span className="wm-result-self-rank">{myRow.rank}위</span>
            <span className="wm-result-self-detail">{myRow.detail}</span>
          </div>
        ) : null}
        <ol className="wm-result-list">
          {rankings.map((r) => {
            const isMe = r.nickname === myNickname;
            return (
              <li
                key={r.userId}
                className={`wm-result-row ${isMe ? "is-me" : ""}`}
              >
                <span className="wm-result-rank">{r.rank}</span>
                <span className="wm-result-name">{r.nickname}</span>
                <span className="wm-result-detail">{r.detail}</span>
              </li>
            );
          })}
        </ol>
        <div className="wm-intro-footer">
          <span className="wm-intro-count-num">{secondsLeft}</span>
          <span className="wm-intro-count-unit">누적 점수 산출 중...</span>
        </div>
      </div>
    </div>
  );
}

function WaitingForOthersView({ score }: { score: number }): ReactElement {
  return (
    <div style={overlayStyle}>
      <div style={{ fontSize: 22, marginBottom: 12, fontWeight: 600 }}>
        다른 플레이어를 기다리는 중…
      </div>
      <div style={{ fontSize: 14, opacity: 0.7 }}>내 점수: {score}점</div>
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
