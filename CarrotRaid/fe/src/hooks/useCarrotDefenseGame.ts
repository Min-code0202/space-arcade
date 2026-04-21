import { useEffect, useRef, useState } from "react";
import type { MutableRefObject } from "react";

import { SOUND_ASSET_PATHS } from "../config/gameAssets";
import {
  COMBO_RESET_MS,
  ENTITY_ANIMATION_MS,
  HUD_PHASE_LABELS,
  PHASE1_CONFIG,
  PHASE2_CONFIG,
  READY_CONFIG,
  SCORE_RULES,
  TRANSITION_CONFIG,
} from "../config/gameConfig";
import { createSeededRandom } from "../utils/seededRandom";
import { createSoundPlayer } from "../utils/sound";
import { scoreFoxHit, scoreRabbitHit } from "../utils/score";
import { createPhase1Entity } from "../utils/spawnPhase1";
import {
  createPhase2BurstBounds,
  createPhase2Entity,
} from "../utils/spawnPhase2";
import type {
  BaseSpawnEntity,
  CarrotDefenseGameState,
  GamePhase,
  GameResult,
  GameStats,
  Phase1SlotEntity,
  Phase2Entity,
  PhaseOverlayContent,
  Size,
  SpawnState,
} from "../types/game";

function createEmptyPhase1Slots(): Array<Phase1SlotEntity | null> {
  return Array.from(
    { length: PHASE1_CONFIG.rows * PHASE1_CONFIG.columns },
    () => null,
  );
}

const INITIAL_STATS: GameStats = {
  rabbitsHit: 0,
  rabbitsMissed: 0,
  foxesHit: 0,
};

function getOverlayCountdownNumberLabel(timeRemainingMs: number) {
  const remainingSeconds = Math.max(1, Math.ceil(timeRemainingMs / 1000));

  if (remainingSeconds <= 1) {
    return "START!";
  }

  return String(remainingSeconds - 1);
}

function getTransitionOverlayTitle(timeRemainingMs: number) {
  const remainingSeconds = Math.max(1, Math.ceil(timeRemainingMs / 1000));

  if (remainingSeconds <= 1) {
    return "START!";
  }

  return String(remainingSeconds - 1);
}

export function useCarrotDefenseGame({
  playAreaSize,
  onFinish,
  seed,
}: {
  playAreaSize: Size;
  onFinish?: (result: GameResult) => void;
  seed?: number | string;
}) {
  const [phase, setPhase] = useState<GamePhase>("ready");
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [timeRemainingMs, setTimeRemainingMs] = useState<number>(
    READY_CONFIG.durationMs,
  );
  const [phase1Slots, setPhase1Slots] = useState<
    Array<Phase1SlotEntity | null>
  >(createEmptyPhase1Slots);
  const [phase2Entities, setPhase2Entities] = useState<Phase2Entity[]>([]);
  const [stats, setStats] = useState<GameStats>(INITIAL_STATS);

  const scoreRef = useRef(score);
  const comboRef = useRef(combo);
  const maxComboRef = useRef(maxCombo);
  const phaseRef = useRef(phase);
  const playAreaSizeRef = useRef(playAreaSize);
  const phase1SlotsRef = useRef(phase1Slots);
  const phase2EntitiesRef = useRef(phase2Entities);
  const pendingPhase2EntitiesRef = useRef<Phase2Entity[]>([]);
  const statsRef = useRef(stats);
  const onFinishRef = useRef(onFinish);
  const phaseTimeoutRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const spawnLoopTimeoutRef = useRef<number | null>(null);
  const comboResetTimeoutRef = useRef<number | null>(null);
  const entityLifecycleFrameRef = useRef<number | null>(null);
  const entityTimersRef = useRef<Map<string, number[]>>(new Map());
  const soundPlayerRef = useRef(createSoundPlayer(SOUND_ASSET_PATHS));
  const randomRef = useRef(createSeededRandom(seed));
  const didFinishRef = useRef(false);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  useEffect(() => {
    comboRef.current = combo;
  }, [combo]);

  useEffect(() => {
    maxComboRef.current = maxCombo;
  }, [maxCombo]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    phase1SlotsRef.current = phase1Slots;
  }, [phase1Slots]);

  useEffect(() => {
    phase2EntitiesRef.current = phase2Entities;
  }, [phase2Entities]);

  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  useEffect(() => {
    playAreaSizeRef.current = playAreaSize;
  }, [playAreaSize]);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  function clearTimer(timerRef: MutableRefObject<number | null>) {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function clearIntervalTimer(timerRef: MutableRefObject<number | null>) {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function clearAnimationFrameTimer(timerRef: MutableRefObject<number | null>) {
    if (timerRef.current !== null) {
      window.cancelAnimationFrame(timerRef.current);
      timerRef.current = null;
    }
  }

  function scheduleComboReset(nextCombo: number) {
    clearTimer(comboResetTimeoutRef);

    if (nextCombo <= 0) {
      return;
    }

    comboResetTimeoutRef.current = window.setTimeout(() => {
      setCombo(0);
      comboResetTimeoutRef.current = null;
    }, COMBO_RESET_MS);
  }

  function resetField() {
    setPhase1Slots(createEmptyPhase1Slots());
    setPhase2Entities([]);
    pendingPhase2EntitiesRef.current = [];
    clearTimer(comboResetTimeoutRef);
    setCombo(0);
  }

  function clearEntityTimers(entityId?: string) {
    if (entityId) {
      const timers = entityTimersRef.current.get(entityId) ?? [];
      timers.forEach((timerId) => window.clearTimeout(timerId));
      entityTimersRef.current.delete(entityId);
      pendingPhase2EntitiesRef.current = pendingPhase2EntitiesRef.current.filter(
        (entity) => entity.id !== entityId,
      );
      return;
    }

    entityTimersRef.current.forEach((timers) => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
    });
    entityTimersRef.current.clear();
    pendingPhase2EntitiesRef.current = [];
  }

  function addEntityTimer(entityId: string, timerId: number) {
    const currentTimers = entityTimersRef.current.get(entityId) ?? [];
    entityTimersRef.current.set(entityId, [...currentTimers, timerId]);
  }

  function patchPhase1Entity(
    entityId: string,
    updater: (entity: Phase1SlotEntity) => Phase1SlotEntity,
  ) {
    setPhase1Slots((currentSlots) =>
      currentSlots.map((entity) =>
        entity?.id === entityId ? updater(entity) : entity,
      ),
    );
  }

  function patchPhase2Entity(
    entityId: string,
    updater: (entity: Phase2Entity) => Phase2Entity,
  ) {
    setPhase2Entities((currentEntities) =>
      currentEntities.map((entity) =>
        entity.id === entityId ? updater(entity) : entity,
      ),
    );
  }

  function removePhase1Entity(entityId: string) {
    setPhase1Slots((currentSlots) =>
      currentSlots.map((entity) => (entity?.id === entityId ? null : entity)),
    );
    clearEntityTimers(entityId);
  }

  function removePhase2Entity(entityId: string) {
    setPhase2Entities((currentEntities) =>
      currentEntities.filter((entity) => entity.id !== entityId),
    );
    pendingPhase2EntitiesRef.current = pendingPhase2EntitiesRef.current.filter(
      (entity) => entity.id !== entityId,
    );
    clearEntityTimers(entityId);
  }

  function applyRabbitMiss() {
    setStats((currentStats) => ({
      ...currentStats,
      rabbitsMissed: currentStats.rabbitsMissed + 1,
    }));
  }

  function resolvePassiveEntityState(
    entity: BaseSpawnEntity,
    now: number,
  ): SpawnState | null {
    const visibleAt = entity.createdAt + ENTITY_ANIMATION_MS.spawning;
    const removeAt = entity.expiresAt + ENTITY_ANIMATION_MS.despawning;

    if (now >= removeAt) {
      return null;
    }

    if (now >= entity.expiresAt) {
      return "despawning";
    }

    if (now >= visibleAt) {
      return "visible";
    }

    return "spawning";
  }

  function advancePhase1Entities(now: number) {
    let missedRabbitCount = 0;

    setPhase1Slots((currentSlots) => {
      let changed = false;

      const nextSlots = currentSlots.map((entity) => {
        if (!entity || entity.clicked || entity.state === "hit") {
          return entity;
        }

        const nextState = resolvePassiveEntityState(entity, now);

        if (nextState === null) {
          if (entity.type === "rabbit" && entity.state !== "despawning") {
            missedRabbitCount += 1;
          }
          changed = true;
          return null;
        }

        if (nextState !== entity.state) {
          if (nextState === "despawning" && entity.type === "rabbit") {
            missedRabbitCount += 1;
          }
          changed = true;
          return {
            ...entity,
            state: nextState,
          };
        }

        return entity;
      });

      return changed ? nextSlots : currentSlots;
    });

    if (missedRabbitCount > 0) {
      setStats((currentStats) => ({
        ...currentStats,
        rabbitsMissed: currentStats.rabbitsMissed + missedRabbitCount,
      }));
    }
  }

  function advancePhase2Entities(now: number) {
    let missedRabbitCount = 0;

    setPhase2Entities((currentEntities) => {
      let changed = false;

      const nextEntities = currentEntities.flatMap((entity) => {
        if (entity.clicked || entity.state === "hit") {
          return [entity];
        }

        const nextState = resolvePassiveEntityState(entity, now);

        if (nextState === null) {
          if (entity.type === "rabbit" && entity.state !== "despawning") {
            missedRabbitCount += 1;
          }
          changed = true;
          return [];
        }

        if (nextState !== entity.state) {
          if (nextState === "despawning" && entity.type === "rabbit") {
            missedRabbitCount += 1;
          }
          changed = true;
          return [
            {
              ...entity,
              state: nextState,
            },
          ];
        }

        return [entity];
      });

      return changed ? nextEntities : currentEntities;
    });

    if (missedRabbitCount > 0) {
      setStats((currentStats) => ({
        ...currentStats,
        rabbitsMissed: currentStats.rabbitsMissed + missedRabbitCount,
      }));
    }
  }

  function startCountdown(durationMs: number, onExpire: () => void) {
    const phaseEndsAt = Date.now() + durationMs;
    setTimeRemainingMs(durationMs);

    clearIntervalTimer(countdownIntervalRef);
    clearTimer(phaseTimeoutRef);

    countdownIntervalRef.current = window.setInterval(() => {
      setTimeRemainingMs(Math.max(0, phaseEndsAt - Date.now()));
    }, 100);

    phaseTimeoutRef.current = window.setTimeout(() => {
      setTimeRemainingMs(0);
      clearIntervalTimer(countdownIntervalRef);
      onExpire();
    }, durationMs);
  }

  function startSpawnLoop(
    spawnOnce: () => void,
    minDelay: number,
    maxDelay: number,
  ) {
    clearTimer(spawnLoopTimeoutRef);

    const loop = () => {
      if (
        phaseRef.current === "ready" ||
        phaseRef.current === "finished" ||
        phaseRef.current === "transition"
      ) {
        return;
      }

      spawnOnce();
      spawnLoopTimeoutRef.current = window.setTimeout(
        loop,
        randomRef.current.nextInt(minDelay, maxDelay),
      );
    };

    spawnLoopTimeoutRef.current = window.setTimeout(
      loop,
      randomRef.current.nextInt(minDelay, maxDelay),
    );
  }

  function spawnPhase1() {
    const now = Date.now();
    const activeSlotIndices = phase1SlotsRef.current.flatMap((entity) =>
      entity ? [entity.slotIndex] : [],
    );

    const entity = createPhase1Entity({
      now,
      activeSlotIndices,
      config: PHASE1_CONFIG,
      rng: randomRef.current,
    });

    if (!entity) {
      return;
    }

    setPhase1Slots((currentSlots) => {
      const nextSlots = [...currentSlots];
      nextSlots[entity.slotIndex] = entity;
      return nextSlots;
    });
  }

  function spawnPhase2() {
    const size = playAreaSizeRef.current;
    if (size.width <= 0 || size.height <= 0) {
      return;
    }

    const burstCount = randomRef.current.nextInt(
      PHASE2_CONFIG.spawnBurstCount.min,
      PHASE2_CONFIG.spawnBurstCount.max,
    );
    const baseNow = Date.now();
    const plannedEntities: Phase2Entity[] = [];
    const occupiedEntities = [
      ...phase2EntitiesRef.current,
      ...pendingPhase2EntitiesRef.current,
    ];
    const burstBounds = createPhase2BurstBounds(
      PHASE2_CONFIG,
      size,
      randomRef.current,
    );

    for (let index = 0; index < burstCount; index += 1) {
      const delay =
        index === 0
          ? 0
          : randomRef.current.nextInt(
              PHASE2_CONFIG.spawnBurstStaggerMs.min,
              PHASE2_CONFIG.spawnBurstStaggerMs.max,
            ) * index;

      const entity = createPhase2Entity({
        now: baseNow + delay,
        config: PHASE2_CONFIG,
        area: size,
        activeEntities: [...occupiedEntities, ...plannedEntities],
        preferredBounds:
          burstBounds.length > 0
            ? burstBounds[index % burstBounds.length]
            : undefined,
        rng: randomRef.current,
      });

      if (!entity) {
        continue;
      }

      plannedEntities.push(entity);
    }

    if (plannedEntities.length === 0) {
      return;
    }

    pendingPhase2EntitiesRef.current = [
      ...pendingPhase2EntitiesRef.current,
      ...plannedEntities,
    ];

    plannedEntities.forEach((entity, index) => {
      const delay = Math.max(0, entity.createdAt - baseNow);

      const spawnTimer = window.setTimeout(() => {
        if (phaseRef.current !== "phase2") {
          return;
        }

        pendingPhase2EntitiesRef.current = pendingPhase2EntitiesRef.current.filter(
          (candidate) => candidate.id !== entity.id,
        );
        setPhase2Entities((currentEntities) => [...currentEntities, entity]);
      }, delay);

      addEntityTimer(entity.id, spawnTimer);
    });
  }

  function handleRabbitHit(rabbitBase: number, includeComboBonus = true) {
    const rabbitResult = scoreRabbitHit(
      comboRef.current,
      rabbitBase,
      includeComboBonus,
    );

    setScore((currentScore) => currentScore + rabbitResult.scoreDelta);
    setCombo(rabbitResult.nextCombo);
    setMaxCombo((currentMaxCombo) =>
      Math.max(currentMaxCombo, rabbitResult.nextCombo),
    );
    scheduleComboReset(rabbitResult.nextCombo);
    setStats((currentStats) => ({
      ...currentStats,
      rabbitsHit: currentStats.rabbitsHit + 1,
    }));
    soundPlayerRef.current.play("rabbitHit");
    return rabbitResult;
  }

  function handleFoxHit(foxPenalty: number) {
    const foxResult = scoreFoxHit(foxPenalty);

    setScore((currentScore) =>
      Math.max(0, currentScore + foxResult.scoreDelta),
    );
    setCombo(foxResult.nextCombo);
    clearTimer(comboResetTimeoutRef);
    setStats((currentStats) => ({
      ...currentStats,
      foxesHit: currentStats.foxesHit + 1,
    }));
    soundPlayerRef.current.play("foxHit");
    return foxResult;
  }

  function hitPhase1Entity(entityId: string) {
    const entity = phase1SlotsRef.current.find(
      (candidate) => candidate?.id === entityId,
    );
    if (!entity || entity.clicked) {
      return null;
    }

    clearEntityTimers(entityId);

    const hitResult =
      entity.type === "rabbit"
        ? handleRabbitHit(SCORE_RULES.phase1.rabbitBase)
        : handleFoxHit(SCORE_RULES.phase1.foxPenalty);

    patchPhase1Entity(entityId, (currentEntity) => ({
      ...currentEntity,
      clicked: true,
      state: "hit",
    }));

    const fadeTimer = window.setTimeout(() => {
      patchPhase1Entity(entityId, (currentEntity) => ({
        ...currentEntity,
        state: "despawning",
      }));
    }, Math.max(220, ENTITY_ANIMATION_MS.hit - 220));

    const removeTimer = window.setTimeout(() => {
      removePhase1Entity(entityId);
    }, ENTITY_ANIMATION_MS.hit);

    addEntityTimer(entityId, fadeTimer);
    addEntityTimer(entityId, removeTimer);
    return {
      ...hitResult,
      type: entity.type,
    };
  }

  function hitPhase2Entity(entityId: string) {
    const entity = phase2EntitiesRef.current.find(
      (candidate) => candidate.id === entityId,
    );
    if (!entity || entity.clicked) {
      return null;
    }

    clearEntityTimers(entityId);

    const hitResult =
      entity.type === "rabbit"
        ? handleRabbitHit(SCORE_RULES.phase2.rabbitBase)
        : handleFoxHit(SCORE_RULES.phase2.foxPenalty);

    patchPhase2Entity(entityId, (currentEntity) => ({
      ...currentEntity,
      clicked: true,
      state: "hit",
    }));

    const fadeTimer = window.setTimeout(() => {
      patchPhase2Entity(entityId, (currentEntity) => ({
        ...currentEntity,
        state: "despawning",
      }));
    }, Math.max(220, ENTITY_ANIMATION_MS.hit - 220));

    const removeTimer = window.setTimeout(() => {
      removePhase2Entity(entityId);
    }, ENTITY_ANIMATION_MS.hit);

    addEntityTimer(entityId, fadeTimer);
    addEntityTimer(entityId, removeTimer);
    return {
      ...hitResult,
      type: entity.type,
    };
  }

  useEffect(() => {
    clearAnimationFrameTimer(entityLifecycleFrameRef);

    if (phase !== "phase1" && phase !== "phase2") {
      return;
    }

    const tick = () => {
      const now = Date.now();

      if (phaseRef.current === "phase1") {
        advancePhase1Entities(now);
      } else if (phaseRef.current === "phase2") {
        advancePhase2Entities(now);
      } else {
        entityLifecycleFrameRef.current = null;
        return;
      }

      entityLifecycleFrameRef.current = window.requestAnimationFrame(tick);
    };

    entityLifecycleFrameRef.current = window.requestAnimationFrame(tick);

    return () => {
      clearAnimationFrameTimer(entityLifecycleFrameRef);
    };
  }, [phase]);

  useEffect(() => {
    if (phase === "ready") {
      resetField();
      setMaxCombo(0);
      clearEntityTimers();
      clearTimer(spawnLoopTimeoutRef);
      startCountdown(READY_CONFIG.durationMs, () => {
        setPhase("phase1");
      });
      return;
    }

    if (phase === "phase1") {
      resetField();
      clearEntityTimers();
      clearTimer(spawnLoopTimeoutRef);
      startCountdown(PHASE1_CONFIG.durationMs, () => {
        setPhase("transition");
      });
      startSpawnLoop(
        spawnPhase1,
        PHASE1_CONFIG.spawnIntervalMs.min,
        PHASE1_CONFIG.spawnIntervalMs.max,
      );
      return;
    }

    if (phase === "transition") {
      resetField();
      clearEntityTimers();
      clearTimer(spawnLoopTimeoutRef);
      soundPlayerRef.current.play("phaseTransition");
      startCountdown(TRANSITION_CONFIG.durationMs, () => {
        setPhase("phase2");
      });
      return;
    }

    if (phase === "phase2") {
      resetField();
      clearEntityTimers();
      clearTimer(spawnLoopTimeoutRef);
      startCountdown(PHASE2_CONFIG.durationMs, () => {
        setPhase("finished");
      });
      startSpawnLoop(
        spawnPhase2,
        PHASE2_CONFIG.spawnIntervalMs.min,
        PHASE2_CONFIG.spawnIntervalMs.max,
      );
      return;
    }

    clearIntervalTimer(countdownIntervalRef);
    clearTimer(phaseTimeoutRef);
    clearTimer(spawnLoopTimeoutRef);
    clearTimer(comboResetTimeoutRef);
    clearAnimationFrameTimer(entityLifecycleFrameRef);
    clearEntityTimers();
    soundPlayerRef.current.play("gameEnd");

    if (!didFinishRef.current) {
      didFinishRef.current = true;
      onFinishRef.current?.({
        score: scoreRef.current,
        combo: comboRef.current,
        maxCombo: maxComboRef.current,
        stats: statsRef.current,
        finishedAt: new Date().toISOString(),
      });
    }
  }, [phase]);

  useEffect(() => {
    return () => {
      clearIntervalTimer(countdownIntervalRef);
      clearTimer(phaseTimeoutRef);
      clearTimer(spawnLoopTimeoutRef);
      clearTimer(comboResetTimeoutRef);
      clearAnimationFrameTimer(entityLifecycleFrameRef);
      clearEntityTimers();
      soundPlayerRef.current.stopAll();
    };
  }, []);

  let overlay: PhaseOverlayContent | null = null;

  if (phase === "ready") {
    overlay = {
      title: getOverlayCountdownNumberLabel(timeRemainingMs),
      message: READY_CONFIG.message,
      demoClick: true,
    };
  } else if (phase === "transition") {
    overlay = {
      label: TRANSITION_CONFIG.title,
      title: getTransitionOverlayTitle(timeRemainingMs),
      message: TRANSITION_CONFIG.message,
    };
  } else if (phase === "finished") {
    overlay = {
      title: "게임 종료",
      message: "결과 랭킹을 기다리는 중입니다...",
    };
  }

  const state: CarrotDefenseGameState = {
    phase,
    score,
    combo,
    timeRemainingMs,
    phase1Slots,
    phase2Entities,
    overlay,
    stats,
  };

  return {
    ...state,
    phaseLabel: HUD_PHASE_LABELS[phase],
    hitPhase1Entity,
    hitPhase2Entity,
  };
}
