import { useCallback, useEffect, useRef, useState } from "react";
import { GAME_CONFIG } from "../constants/gameConfig";
import type { NPCReaction, NPCType } from "../types";

type ScoreGainFlash = { key: number; value: number } | null;

export function useButlerNpc() {
  const [isNPCVisible, setIsNPCVisible] = useState(false);
  const [npcMessage, setNpcMessage] = useState("");
  const [npcType, setNpcType] = useState<NPCType>("intro");
  const [npcReaction, setNpcReaction] = useState<NPCReaction>("idle");
  const [npcDialogCycle, setNpcDialogCycle] = useState(0);
  const [scoreGainFlash, setScoreGainFlash] = useState<ScoreGainFlash>(null);

  const hintTimerRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const scoreFlashTimerRef = useRef<number | null>(null);
  const scoreFlashKeyRef = useRef(0);

  const clearHintTimer = useCallback(() => {
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }, []);

  const clearReactionTimer = useCallback(() => {
    if (reactionTimerRef.current !== null) {
      window.clearTimeout(reactionTimerRef.current);
      reactionTimerRef.current = null;
    }
  }, []);

  const clearScoreFlashTimer = useCallback(() => {
    if (scoreFlashTimerRef.current !== null) {
      window.clearTimeout(scoreFlashTimerRef.current);
      scoreFlashTimerRef.current = null;
    }
  }, []);

  const clearTransientTimers = useCallback(() => {
    clearHintTimer();
    clearReactionTimer();
    clearScoreFlashTimer();
  }, [clearHintTimer, clearReactionTimer, clearScoreFlashTimer]);

  const showNPC = useCallback(
    (type: NPCType, message: string, durationMs?: number) => {
      clearHintTimer();
      setNpcType(type);
      setNpcMessage(message);
      setNpcDialogCycle((prev) => prev + 1);
      setIsNPCVisible(true);
      if (type === "hint") return;
      if (durationMs && durationMs > 0) {
        hintTimerRef.current = window.setTimeout(() => {
          setIsNPCVisible(false);
        }, durationMs);
      }
    },
    [clearHintTimer]
  );

  const triggerReaction = useCallback(
    (reaction: NPCReaction) => {
      clearReactionTimer();
      setNpcReaction(reaction);
      reactionTimerRef.current = window.setTimeout(() => {
        setNpcReaction("idle");
      }, GAME_CONFIG.reactionMs);
    },
    [clearReactionTimer]
  );

  const triggerScoreGainFlash = useCallback(
    (value: number) => {
      clearScoreFlashTimer();
      scoreFlashKeyRef.current += 1;
      setScoreGainFlash({ key: scoreFlashKeyRef.current, value });
      scoreFlashTimerRef.current = window.setTimeout(() => {
        setScoreGainFlash(null);
      }, GAME_CONFIG.scoreFloatMs);
    },
    [clearScoreFlashTimer]
  );

  const resetNpcState = useCallback(() => {
    setIsNPCVisible(false);
    setNpcMessage("");
    setNpcType("intro");
    setNpcReaction("idle");
    setScoreGainFlash(null);
  }, []);

  useEffect(
    () => () => {
      clearTransientTimers();
    },
    [clearTransientTimers]
  );

  return {
    isNPCVisible,
    npcMessage,
    npcType,
    npcReaction,
    npcDialogCycle,
    scoreGainFlash,
    setIsNPCVisible,
    setNpcMessage,
    setNpcType,
    setNpcReaction,
    setScoreGainFlash,
    clearTransientTimers,
    showNPC,
    triggerReaction,
    triggerScoreGainFlash,
    resetNpcState
  };
}
