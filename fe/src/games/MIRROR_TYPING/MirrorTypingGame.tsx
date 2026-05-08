import { useCallback, useEffect, useRef, useState } from "react";
import type { Client } from "@stomp/stompjs";
import { BUTLER_DIALOG } from "./game/constants/butlerDialog";
import { ChapterIntro } from "./game/components/ChapterIntro";
import { ComboBadge } from "./game/components/ComboBadge";
import { GameHud } from "./game/components/GameHud";
import { InputPanel } from "./game/components/InputPanel";
import { IntroTutorialOverlay } from "./game/components/IntroTutorialOverlay";
import { MirrorBoard } from "./game/components/MirrorBoard";
import { NPCContainer } from "./game/components/NPCContainer";
import { RankingPanel } from "./game/components/RankingPanel";
import { useAudio } from "./game/hooks/useAudio";
import { useMirrorTypingGame } from "./game/hooks/useMirrorTypingGame";
import { usePhaseCountdown } from "./game/hooks/usePhaseCountdown";
import { useRanking, type LiveParticipant } from "./game/hooks/useRanking";
import type { RoundNumber } from "./game/types";
import { registerRoomListener, unregisterRoomListener } from "../../lib/roomEvents";
import {
  useMinigameSync,
  useScheduledFlowStart,
  useServerClock,
  type MinigameStartCommon,
} from "../../lib/minigameSync";
import WaitingForOthers from "../../components/WaitingForOthers";
import type { SocketEvent } from "../../types/game";
import MinigameResultRanking from "../../components/MinigameResultRanking";

type MirrorTypingMatchInfo = MinigameStartCommon;

function normalizeMirrorStart(raw: unknown): MirrorTypingMatchInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const matchId = typeof r.matchId === "string" ? r.matchId : null;
  const serverNow = typeof r.serverNow === "number" ? r.serverNow : null;
  const scheduledStartAt =
    typeof r.scheduledStartAt === "number" ? r.scheduledStartAt : null;
  if (matchId == null || serverNow == null || scheduledStartAt == null) {
    return null;
  }
  return { matchId, serverNow, scheduledStartAt };
}

type MirrorTypingGameProps = {
  roomId: string;
  myNickname: string;
  socket: Client;
  onEnd: (score: number) => void;
};

export function MirrorTypingGame({ roomId, myNickname, socket, onEnd }: MirrorTypingGameProps) {
  // 공용 START/READY 라이프사이클: buffer consume + 구독 + READY publish.
  const matchInfoFromSync = useMinigameSync<MirrorTypingMatchInfo>({
    // BE의 RoomEventType은 MIRROR_START (MIRROR_TYPING_START 아님 — 이름 불일치 주의).
    startEvent: "MIRROR_START",
    socket,
    roomId,
    normalize: normalizeMirrorStart,
  });

  // DEV: 소켓이 없으면 BE의 MIRROR_TYPING_START 응답이 없으므로 mock matchInfo 주입.
  const [devMatchInfo, setDevMatchInfo] = useState<MirrorTypingMatchInfo | null>(
    null,
  );
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (socket?.connected) return;
    if (matchInfoFromSync || devMatchInfo) return;
    const now = Date.now();
    setDevMatchInfo({
      matchId: "dev-mirror",
      serverNow: now,
      scheduledStartAt: now + 2000, // DEV: 2초 대기
    });
  }, [socket, matchInfoFromSync, devMatchInfo]);

  const matchInfo = matchInfoFromSync ?? devMatchInfo;
  const flowStarted = useScheduledFlowStart(matchInfo);

  // BE serverNow 기반 wall-clock 보정.
  const { getServerTime } = useServerClock(matchInfo);

  // 새로고침 재합류 보존 키 — 매치(scheduledStartAt) 단위.
  const persistKey = matchInfo
    ? `mirror:state:${matchInfo.scheduledStartAt}`
    : null;


  const {
    gamePhase,
    currentRound,
    totalRounds,
    sessionSeed,
    score,
    combo,
    maxCombo,
    comboMultiplier,
    perfectCount,
    currentQuestionIndex,
    currentWord,
    currentPattern,
    currentGimmick,
    currentRoundData,
    userInput,
    feedbackState,
    wordPosition,
    timeLeftRatio,
    isWordSettled,
    inputMatchState,
    totalQuestions,
    isIntro,
    isNPCVisible,
    npcMessage,
    npcType,
    npcReaction,
    npcDialogCycle,
    scoreGainFlash,
    comboBreakFlash,
    result,
    setUserInput,
    startGame,
    startNextRound,
    judgeAnswer,
    hydrateProgress,
    resyncToSavedState,
    isScoreLocked
  } = useMirrorTypingGame();

  const audio = useAudio();
  const [chapterIntroFor, setChapterIntroFor] = useState<RoundNumber | null>(null);
  const prevFeedbackRef = useRef(feedbackState);
  const completeFiredRef = useRef(false);
  const prevScoreRef = useRef(0);

  // 서버 MIRROR_SCORE_UPDATE broadcast로 받은 실시간 참가자 점수
  const [liveParticipants, setLiveParticipants] = useState<LiveParticipant[]>([]);
  useEffect(() => {
    const onEvent = (event: SocketEvent) => {
      if (event.eventType !== "MIRROR_SCORE_UPDATE") return;
      const payload = event.payload as { participants?: LiveParticipant[] } | undefined;
      if (!Array.isArray(payload?.participants)) return;
      setLiveParticipants(payload.participants);
    };
    registerRoomListener(onEvent);
    return () => unregisterRoomListener(onEvent);
  }, []);

  const ranking = useRanking(score, myNickname, liveParticipants);

  // ─── 백엔드 통신 ─────────────────────────────────────────
  const sendScoreDelta = useCallback(
    (delta: number) => {
      if (!socket?.connected || !roomId || delta <= 0) return;
      socket.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({
          eventType: "MIRROR_SCORE_UPDATE",
          payload: { delta }
        })
      });
    },
    [socket, roomId]
  );

  // 점수 변동 추적: score 증가분만 MIRROR_SCORE_UPDATE로 송신
  useEffect(() => {
    const delta = score - prevScoreRef.current;
    prevScoreRef.current = score;
    if (delta > 0) sendScoreDelta(delta);
  }, [score, sendScoreDelta]);

  // 종료 시: 서버에는 즉시 MIRROR_END_MINIGAME publish, FE는 7초간 결과 랭킹 노출
  // 후 onEnd 호출 → GamePage가 다음 게임 전환 처리
  const [showResultOverlay, setShowResultOverlay] = useState(false);
  useEffect(() => {
    if (gamePhase !== "result") {
      completeFiredRef.current = false;
      return;
    }
    if (completeFiredRef.current) return;
    completeFiredRef.current = true;
    if (socket?.connected && roomId) {
      socket.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({
          eventType: "MIRROR_END_MINIGAME",
          payload: {
            finalScore: result.score,
            maxCombo: result.maxCombo,
            perfectCount: result.perfectCount,
            round1Score: result.round1Score,
            round2Score: result.round2Score,
            round3Score: result.round3Score
          }
        })
      });
    }
    setShowResultOverlay(true);
  }, [gamePhase, result, socket, roomId]);

  const handleResultComplete = useCallback(() => {
    setShowResultOverlay(false);
    onEnd(result.score);
  }, [onEnd, result.score]);

  useEffect(() => {
    if (gamePhase === "result") {
      audio.stopBgm();
      return;
    }
    if (isIntro) {
      audio.playBgm("ambient");
    } else if (currentRound === 3 && gamePhase === "playing") {
      audio.playBgm("round3");
    } else if (gamePhase === "playing") {
      audio.playBgm("ambient");
    }
  }, [audio, currentRound, gamePhase, isIntro]);

  // autoplay 정책 우회: 첫 사용자 인터랙션 시 BGM 강제 재시도
  useEffect(() => {
    const retryBgm = () => {
      if (gamePhase === "result") return;
      if (isIntro) audio.playBgm("ambient");
      else if (currentRound === 3 && gamePhase === "playing") audio.playBgm("round3");
      else if (gamePhase === "playing") audio.playBgm("ambient");
      window.removeEventListener("pointerdown", retryBgm);
      window.removeEventListener("keydown", retryBgm);
    };
    window.addEventListener("pointerdown", retryBgm);
    window.addEventListener("keydown", retryBgm);
    return () => {
      window.removeEventListener("pointerdown", retryBgm);
      window.removeEventListener("keydown", retryBgm);
    };
  }, [audio, currentRound, gamePhase, isIntro]);

  useEffect(() => {
    if (prevFeedbackRef.current === feedbackState) return;
    if (feedbackState === "correct") {
      audio.playSfx("correct", { pitch: combo >= 5 ? 1.1 + Math.min(0.3, combo * 0.02) : 1 });
    } else if (feedbackState === "wrong") {
      audio.playSfx("wrong");
    }
    prevFeedbackRef.current = feedbackState;
  }, [audio, combo, feedbackState]);

  useEffect(() => {
    if (comboBreakFlash > 0) audio.playSfx("combo-break");
  }, [audio, comboBreakFlash]);

  const introCountdown = usePhaseCountdown({
    // gate(matchInfo + flowStarted) 열리기 전엔 countdown 정지 — intro가 백그라운드에서
    // 끝나버려 gate 열렸을 땐 이미 게임 진행 상태인 race 방지.
    enabled: isIntro && Boolean(matchInfo) && flowStarted,
    seconds: 5,
    onComplete: () => {
      startGame();
    }
  });

  // 새로고침 재합류 — scheduledStartAt이 한참 전이면 intro 스킵 + localStorage에서 진행 복원.
  // BE는 score를 누적 관리하지만 새로고침 시 FE 로컬 score는 0이라 HUD가 0으로 보이는 문제.
  // BE의 MIRROR_SCORE_UPDATE는 delta(증가분)만 받으므로, 복원된 score 위에 새 입력 점수 누적.
  const resyncedRef = useRef(false);
  useEffect(() => {
    if (resyncedRef.current) return;
    if (!matchInfo || !flowStarted || !isIntro) return;
    // intro 5s + 약간의 여유(2s) — 정상 mount 시엔 elapsed가 0~3s 정도.
    // BE 시각 기준으로 비교해 FE 시계 skew 영향 제거.
    const elapsed = getServerTime() - matchInfo.scheduledStartAt;
    if (elapsed <= 7000) return;
    resyncedRef.current = true;
    // 복원할 진행도 읽기
    if (persistKey) {
      try {
        const saved = localStorage.getItem(persistKey);
        if (saved) {
          const parsed = JSON.parse(saved) as Record<string, unknown>;
          // 보존된 상태로 단일 batch 적용 — startGame()을 거치지 않아 시드가 바뀌지 않음.
          resyncToSavedState({
            score: typeof parsed.score === "number" ? parsed.score : undefined,
            maxCombo:
              typeof parsed.maxCombo === "number" ? parsed.maxCombo : undefined,
            perfectCount:
              typeof parsed.perfectCount === "number"
                ? parsed.perfectCount
                : undefined,
            roundScores: Array.isArray(parsed.roundScores)
              ? (parsed.roundScores as [number, number, number])
              : undefined,
            currentRound:
              typeof parsed.currentRound === "number"
                ? (parsed.currentRound as 1 | 2 | 3)
                : undefined,
            currentQuestionIndex:
              typeof parsed.currentQuestionIndex === "number"
                ? parsed.currentQuestionIndex
                : undefined,
            sessionSeed:
              typeof parsed.sessionSeed === "number"
                ? parsed.sessionSeed
                : undefined,
            savedAt:
              typeof parsed.savedAt === "number" ? parsed.savedAt : undefined,
          }, getServerTime);
          // 복원된 score는 BE에 다시 전송하지 않음 — BE는 이미 같은 값을 누적해 갖고 있음.
          // prevScoreRef도 복원된 값으로 맞춰서 mount 직후 delta=score - 0 같은 거짓 송신 방지.
          if (typeof parsed.score === "number" && parsed.score > 0) {
            prevScoreRef.current = parsed.score;
          }
          return;
        }
      } catch {
        // silent
      }
    }
    // 보존본 없으면 그냥 intro만 스킵
    startGame();
  }, [
    matchInfo,
    flowStarted,
    isIntro,
    startGame,
    hydrateProgress,
    resyncToSavedState,
    persistKey,
    getServerTime,
  ]);

  // 점수/콤보/라운드/문제 인덱스를 localStorage에 보존 — 새로고침 재합류 복원용.
  // 라운드/문제 인덱스를 함께 보존해서 재합류 시 라운드1 처음부터가 아닌 정확한 위치 재개.
  useEffect(() => {
    if (!persistKey) return;
    if (gamePhase === "result") {
      try {
        localStorage.removeItem(persistKey);
      } catch {
        // silent
      }
      return;
    }
    if (
      score === 0 &&
      maxCombo === 0 &&
      perfectCount === 0 &&
      currentRound === 1 &&
      currentQuestionIndex === 0
    )
      return;
    try {
      localStorage.setItem(
        persistKey,
        JSON.stringify({
          score,
          maxCombo,
          perfectCount,
          roundScores: [result.round1Score, result.round2Score, result.round3Score],
          currentRound,
          currentQuestionIndex,
          sessionSeed,
          // 재합류 시 경과 시간 만큼 진행도 advance 하기 위한 wall-clock 앵커. BE 시각 기준.
          savedAt: getServerTime(),
        }),
      );
    } catch {
      // silent
    }
  }, [
    persistKey,
    score,
    maxCombo,
    perfectCount,
    result,
    gamePhase,
    currentRound,
    currentQuestionIndex,
    sessionSeed,
  ]);

  useEffect(() => {
    if (gamePhase === "round-clear" && currentRound < totalRounds) {
      const nextRound = (currentRound + 1) as RoundNumber;
      setChapterIntroFor(nextRound);
    }
  }, [currentRound, gamePhase, totalRounds]);

  const chapterIntroCountdown = usePhaseCountdown({
    enabled: chapterIntroFor !== null && gamePhase === "round-clear",
    seconds: 3,
    onComplete: () => {
      if (chapterIntroFor === null) return;
      startNextRound();
      setChapterIntroFor(null);
    }
  });

  // gate 체크는 가장 먼저 — 닫힌 동안엔 어떤 게임 상태도 노출하지 않음.
  // (isIntro/gamePhase 체크가 먼저 오면 gate 닫혔는데 IntroTutorialOverlay 먼저 보이고
  //  countdown이 못 도는 상태로 멈춤)
  if (!matchInfo || !flowStarted) {
    return (
      <div className="relative w-full h-full">
        <WaitingForOthers />
      </div>
    );
  }

  if (isIntro) {
    return (
      <main className="mx-auto flex h-full w-full items-center px-4 py-8">
        <IntroTutorialOverlay countdown={introCountdown} />
      </main>
    );
  }

  if (gamePhase === "result") {
    return (
      <main className="relative h-full w-full">
        {showResultOverlay ? (
          <MinigameResultRanking
            participants={liveParticipants}
            myNickname={myNickname ?? ""}
            onComplete={handleResultComplete}
          />
        ) : null}
      </main>
    );
  }

  const chapterNarration = chapterIntroFor !== null ? BUTLER_DIALOG.chapters[chapterIntroFor] : "";
  const chapterTitle = chapterIntroFor !== null ? ROUND_TITLES[chapterIntroFor] : "";

  return (
    <main className="mx-auto h-full w-full px-4 py-1">
      <section className="game-layout mx-auto flex w-full max-w-295 flex-col gap-3">
        <div className="top-command-row">
          <aside className="butler-wing">
            <NPCContainer
              visible={isNPCVisible && npcType === "hint"}
              mode="hint"
              message={npcMessage}
              reaction={npcReaction}
              speaking={isNPCVisible && npcType === "hint"}
              cycleKey={npcDialogCycle}
              dimSpeech={userInput.length > 0}
            />
            <RankingPanel top3={ranking.top3} myRank={ranking.myRank} myScore={ranking.myScore} />
          </aside>
          <div className="hud-wing">
            <GameHud
              currentRound={currentRound}
              totalRounds={totalRounds}
              roundTitle={currentRoundData.title}
              score={score}
              combo={combo}
              comboMultiplier={comboMultiplier}
              maxCombo={maxCombo}
              perfectCount={perfectCount}
              currentQuestionIndex={currentQuestionIndex}
              totalQuestions={totalQuestions}
              feedbackState={feedbackState}
              timeLeftRatio={timeLeftRatio}
              comboBreakFlash={comboBreakFlash}
            />
          </div>
        </div>

        <section className="game-stage">
          <MirrorBoard
            currentRound={currentRound}
            word={currentWord}
            pattern={currentPattern}
            wordPosition={wordPosition}
            feedbackState={feedbackState}
            scoreGainFlash={scoreGainFlash}
            gimmick={currentGimmick}
            isWordSettled={isWordSettled}
          />
          <InputPanel
            userInput={userInput}
            feedbackState={feedbackState}
            inputMatchState={inputMatchState}
            onChange={setUserInput}
            onSubmit={() => judgeAnswer(userInput)}
          />
          <ComboBadge combo={combo} comboBreakFlash={comboBreakFlash} />
        </section>
      </section>

      {/* 재접속 후 점수 잠금 안내 — 같은 게임 두 번 플레이로 인한 뻥튀기 방지 정책.
          gamePhase==="result"는 이미 위에서 early return으로 처리됨. */}
      {isScoreLocked && (
        <div
          role="status"
          style={{
            position: "fixed",
            top: "12%",
            left: "50%",
            transform: "translateX(-50%)",
            background:
              "linear-gradient(180deg, rgba(0,0,0,0.85), rgba(20,20,40,0.85))",
            padding: "20px 40px",
            borderRadius: 14,
            fontSize: 26,
            fontWeight: 800,
            color: "#ffe28a",
            border: "3px solid rgba(255,226,138,0.7)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
            textAlign: "center",
            zIndex: 80,
            pointerEvents: "none",
          }}
        >
          🔄 재접속됨
          <div style={{ fontSize: 16, fontWeight: 600, marginTop: 6, color: "#fff" }}>
            추가 점수 인정 안 됨
          </div>
        </div>
      )}

      {chapterIntroFor !== null ? (
        <ChapterIntro
          round={chapterIntroFor}
          title={chapterTitle}
          narration={chapterNarration}
          countdown={chapterIntroCountdown}
        />
      ) : null}
    </main>
  );
}

const ROUND_TITLES: Record<RoundNumber, string> = {
  1: "성의 복도",
  2: "반전된 세계",
  3: "깨진 거울"
};

export default MirrorTypingGame;
