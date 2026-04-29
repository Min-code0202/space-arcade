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
  type MinigameStartCommon,
} from "../../lib/minigameSync";
import WaitingForOthers from "../../components/WaitingForOthers";
import type { SocketEvent } from "../../types/game";
import MinigameResultRanking from "../../components/MinigameResultRanking";

interface MirrorTypingMatchInfo extends MinigameStartCommon {}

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
  const matchInfo = useMinigameSync<MirrorTypingMatchInfo>({
    startEvent: "MIRROR_TYPING_START",
    readyEvent: "MIRROR_TYPING_READY",
    socket,
    roomId,
    normalize: normalizeMirrorStart,
  });
  const flowStarted = useScheduledFlowStart(matchInfo);


  const {
    gamePhase,
    currentRound,
    totalRounds,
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
    judgeAnswer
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
    enabled: isIntro,
    seconds: 5,
    onComplete: () => {
      startGame();
    }
  });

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

  // TODO(BE MIRROR_TYPING_START 추가 후): 아래 gate 다시 활성화.
  //   if (!matchInfo || !flowStarted) return <WaitingForOthers />;
  // 현재는 BE가 *_START 안 보내서 matchInfo가 항상 null → 게임 자체 인트로 끝나고 전환되는 버그 발생.
  // matchInfo / flowStarted는 미사용이지만 wiring은 유지 (BE 도입 시 한 줄로 활성화 가능).
  void matchInfo;
  void flowStarted;

  return (
    <main className="mx-auto h-full w-full px-4 py-5">
      <section className="game-layout mx-auto flex w-full max-w-[1180px] flex-col gap-3">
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
