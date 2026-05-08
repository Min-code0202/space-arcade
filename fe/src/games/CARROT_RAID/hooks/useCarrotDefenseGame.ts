import { useCallback, useEffect, useRef, useState } from "react";
import type { MutableRefObject } from "react";

import { useVisibilitySync } from "../../../hooks/useVisibilitySync";
import { HAMMER_SWING_EVENT } from "../components/HammerCursor";
import { SOUND_ASSET_PATHS } from "../config/gameAssets";
import {
  COMBO_RESET_MS,
  ENTITY_ANIMATION_MS,
  GOLDEN_RABBIT_CONFIG,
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
import { createPhase2Entity } from "../utils/spawnPhase2";
import { rampVisibleDurationMs } from "../utils/visibleDurationRamp";
import type { StartMinigamePayload } from "../socket/types";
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
  matchInfo,
  waitForMatch = false,
  getServerTime,
}: {
  playAreaSize: Size;
  onFinish?: (result: GameResult) => void;
  seed?: number | string;
  matchInfo?: StartMinigamePayload | null;
  waitForMatch?: boolean;
  /**
   * BE serverNow 기반 wall-clock 보정 함수 — App에서 useServerClock으로 받아 주입.
   * 이 hook 내부에서 useServerClock 호출하면 mount가 늦어 stale offset 됨.
   */
  getServerTime?: () => number;
}) {
  const nowFn = getServerTime ?? Date.now;

  const initialPhase: GamePhase = waitForMatch ? "waiting" : "ready";
  const [phase, setPhase] = useState<GamePhase>(initialPhase);

  // 새로고침 재합류 — score를 localStorage에 매치별로 보존하고 mount 시 복원.
  // BE는 SCORE_UPDATE를 누적이 아닌 덮어쓰기로 처리할 수 있어 FE 0으로 시작하면 BE 점수도 0이 됨.
  const persistKey = matchInfo
    ? `carrot:score:${matchInfo.scheduledStartAt}`
    : null;
  const restoredScore = (() => {
    if (!persistKey) return 0;
    try {
      const v = localStorage.getItem(persistKey);
      if (!v) return 0;
      const n = parseInt(v, 10);
      return isNaN(n) || n < 0 ? 0 : n;
    } catch {
      return 0;
    }
  })();
  const [score, setScore] = useState(restoredScore);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [timeRemainingMs, setTimeRemainingMs] = useState<number>(
    waitForMatch ? 0 : READY_CONFIG.durationMs,
  );

  const matchConfigRef = useRef<{
    readyDurationMs: number;
    phase1DurationMs: number;
    transitionDurationMs: number;
    phase2DurationMs: number;
  }>({
    readyDurationMs: READY_CONFIG.durationMs,
    phase1DurationMs: PHASE1_CONFIG.durationMs,
    transitionDurationMs: TRANSITION_CONFIG.durationMs,
    phase2DurationMs: PHASE2_CONFIG.durationMs,
  });
  const matchInfoAppliedRef = useRef(false);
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
  // 백그라운드 탭 → 복귀 시 phase 만료를 즉시 판정하기 위한 wall-clock 기준 시각.
  // 백그라운드에서 setTimeout이 throttle되어 뒤늦게 발화하는 것을 보정한다.
  const phaseEndsAtRef = useRef<number | null>(null);
  const phaseExpireCallbackRef = useRef<(() => void) | null>(null);
  const spawnLoopTimeoutRef = useRef<number | null>(null);
  const comboResetTimeoutRef = useRef<number | null>(null);
  const entityLifecycleFrameRef = useRef<number | null>(null);
  const entityTimersRef = useRef<Map<string, number[]>>(new Map());
  const soundPlayerRef = useRef(createSoundPlayer(SOUND_ASSET_PATHS));
  const randomRef = useRef(createSeededRandom(seed));
  const didFinishRef = useRef(false);
  const phaseStartedAtRef = useRef<number>(0);
  const phase1GoldenTriggersRef = useRef<number[]>([]);
  const phase2GoldenTriggersRef = useRef<number[]>([]);

  useEffect(() => {
    scoreRef.current = score;
    // 점수 변경 시마다 localStorage 갱신. 새로고침 시 복원용.
    if (!persistKey) return;
    if (phaseRef.current === "finished") {
      try {
        localStorage.removeItem(persistKey);
      } catch {
        // silent
      }
      return;
    }
    if (score > 0) {
      try {
        localStorage.setItem(persistKey, String(score));
      } catch {
        // silent
      }
    }
  }, [score, persistKey]);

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
      pendingPhase2EntitiesRef.current =
        pendingPhase2EntitiesRef.current.filter(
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
    const currentSlots = phase1SlotsRef.current;
    let changed = false;
    let missedRabbitCount = 0;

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

    if (changed) {
      setPhase1Slots(nextSlots);
    }

    if (missedRabbitCount > 0) {
      setStats((currentStats) => ({
        ...currentStats,
        rabbitsMissed: currentStats.rabbitsMissed + missedRabbitCount,
      }));
    }
  }

  function advancePhase2Entities(now: number) {
    const currentEntities = phase2EntitiesRef.current;
    let changed = false;
    let missedRabbitCount = 0;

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

    if (changed) {
      setPhase2Entities(nextEntities);
    }

    if (missedRabbitCount > 0) {
      setStats((currentStats) => ({
        ...currentStats,
        rabbitsMissed: currentStats.rabbitsMissed + missedRabbitCount,
      }));
    }
  }

  function startCountdown(durationMs: number, onExpire: () => void) {
    const phaseStartedAt = Date.now();
    phaseStartedAtRef.current = phaseStartedAt;
    const phaseEndsAt = phaseStartedAt + durationMs;
    phaseEndsAtRef.current = phaseEndsAt;
    setTimeRemainingMs(durationMs);

    clearIntervalTimer(countdownIntervalRef);
    clearTimer(phaseTimeoutRef);

    // 만료 콜백을 ref로 — visibility resume 시 즉시 발화 가능하게.
    // 1회 발화 보장(setTimeout 또는 visibility 둘 중 하나만 호출).
    let fired = false;
    const fire = () => {
      if (fired) return;
      fired = true;
      phaseEndsAtRef.current = null;
      phaseExpireCallbackRef.current = null;
      setTimeRemainingMs(0);
      clearIntervalTimer(countdownIntervalRef);
      clearTimer(phaseTimeoutRef);
      onExpire();
    };
    phaseExpireCallbackRef.current = fire;

    countdownIntervalRef.current = window.setInterval(() => {
      setTimeRemainingMs(Math.max(0, phaseEndsAt - Date.now()));
    }, 100);

    phaseTimeoutRef.current = window.setTimeout(() => {
      fire();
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
    const activeCount = phase1SlotsRef.current.reduce(
      (total, entity) =>
        entity && (entity.state === "spawning" || entity.state === "visible")
          ? total + 1
          : total,
      0,
    );
    const availableCap = Math.max(
      0,
      PHASE1_CONFIG.maxActiveEntities - activeCount,
    );

    if (availableCap === 0) {
      return;
    }

    const occupiedSlotIndices = phase1SlotsRef.current.flatMap((entity) =>
      entity ? [entity.slotIndex] : [],
    );
    const requestedBurst = randomRef.current.nextInt(
      PHASE1_CONFIG.spawnBurstCount.min,
      PHASE1_CONFIG.spawnBurstCount.max,
    );
    const burstCount = Math.min(requestedBurst, availableCap);
    const visibleDurationMs = rampVisibleDurationMs(
      PHASE1_CONFIG.visibleDurationMs,
      now - phaseStartedAtRef.current,
    );
    const spawned: Phase1SlotEntity[] = [];
    const goldenTriggers = phase1GoldenTriggersRef.current;
    const elapsed = now - phaseStartedAtRef.current;

    for (let index = 0; index < burstCount; index += 1) {
      const useGolden =
        goldenTriggers.length > 0 &&
        elapsed >= goldenTriggers[0] &&
        spawned.every((candidate) => !candidate.isGolden);
      const entity = createPhase1Entity({
        now,
        activeSlotIndices: [
          ...occupiedSlotIndices,
          ...spawned.map((candidate) => candidate.slotIndex),
        ],
        config: PHASE1_CONFIG,
        visibleDurationMs: useGolden
          ? Math.max(
              200,
              Math.round(
                visibleDurationMs * GOLDEN_RABBIT_CONFIG.phase1VisibleFactor,
              ),
            )
          : visibleDurationMs,
        forcedType: useGolden ? "rabbit" : undefined,
        isGolden: useGolden || undefined,
        rng: randomRef.current,
      });

      if (!entity) {
        break;
      }

      if (useGolden) {
        goldenTriggers.shift();
      }

      spawned.push(entity);
    }

    if (spawned.length === 0) {
      return;
    }

    setPhase1Slots((currentSlots) => {
      const nextSlots = [...currentSlots];
      for (const entity of spawned) {
        nextSlots[entity.slotIndex] = entity;
      }
      return nextSlots;
    });
  }

  function spawnPhase2() {
    const burstCount = randomRef.current.nextInt(
      PHASE2_CONFIG.spawnBurstCount.min,
      PHASE2_CONFIG.spawnBurstCount.max,
    );
    const baseNow = Date.now();
    const plannedEntities: Phase2Entity[] = [];
    const occupiedSlotIndices = [
      ...phase2EntitiesRef.current.map((entity) => entity.slotIndex),
      ...pendingPhase2EntitiesRef.current.map((entity) => entity.slotIndex),
    ];

    let activeRabbits = 0;
    let activeFoxes = 0;
    const tallyEntity = (entity: Phase2Entity) => {
      if (entity.state !== "spawning" && entity.state !== "visible") {
        return;
      }
      if (entity.type === "rabbit") {
        activeRabbits += 1;
      } else {
        activeFoxes += 1;
      }
    };
    phase2EntitiesRef.current.forEach(tallyEntity);
    pendingPhase2EntitiesRef.current.forEach(tallyEntity);

    let rabbitCap = Math.max(0, PHASE2_CONFIG.maxActiveRabbits - activeRabbits);
    let foxCap = Math.max(0, PHASE2_CONFIG.maxActiveFoxes - activeFoxes);
    const goldenTriggers = phase2GoldenTriggersRef.current;
    let goldenConsumedThisBurst = false;

    for (let index = 0; index < burstCount; index += 1) {
      if (rabbitCap === 0 && foxCap === 0) {
        break;
      }

      const delay =
        index === 0
          ? 0
          : randomRef.current.nextInt(
              PHASE2_CONFIG.spawnBurstStaggerMs.min,
              PHASE2_CONFIG.spawnBurstStaggerMs.max,
            ) * index;

      const spawnAt = baseNow + delay;
      const elapsed = spawnAt - phaseStartedAtRef.current;
      const canForceGolden =
        !goldenConsumedThisBurst &&
        goldenTriggers.length > 0 &&
        elapsed >= goldenTriggers[0] &&
        rabbitCap > 0;

      const wantsRabbit =
        randomRef.current.next() < PHASE2_CONFIG.rabbitProbability;
      let type: "rabbit" | "fox";
      if (canForceGolden) {
        type = "rabbit";
      } else if (wantsRabbit && rabbitCap > 0) {
        type = "rabbit";
      } else if (!wantsRabbit && foxCap > 0) {
        type = "fox";
      } else if (rabbitCap > 0) {
        type = "rabbit";
      } else {
        type = "fox";
      }

      const visibleDurationMs = canForceGolden
        ? GOLDEN_RABBIT_CONFIG.phase2VisibleDurationMs
        : rampVisibleDurationMs(PHASE2_CONFIG.visibleDurationMs, elapsed);
      const entity = createPhase2Entity({
        now: spawnAt,
        config: PHASE2_CONFIG,
        activeSlotIndices: [
          ...occupiedSlotIndices,
          ...plannedEntities.map((planned) => planned.slotIndex),
        ],
        visibleDurationMs,
        forcedType: type,
        isGolden: canForceGolden || undefined,
        rng: randomRef.current,
      });

      if (!entity) {
        continue;
      }

      if (canForceGolden) {
        goldenTriggers.shift();
        goldenConsumedThisBurst = true;
      }

      if (type === "rabbit") {
        rabbitCap -= 1;
      } else {
        foxCap -= 1;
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

    plannedEntities.forEach((entity) => {
      const delay = Math.max(0, entity.createdAt - baseNow);

      const spawnTimer = window.setTimeout(() => {
        if (phaseRef.current !== "phase2") {
          return;
        }

        pendingPhase2EntitiesRef.current =
          pendingPhase2EntitiesRef.current.filter(
            (candidate) => candidate.id !== entity.id,
          );
        setPhase2Entities((currentEntities) => [...currentEntities, entity]);
      }, delay);

      addEntityTimer(entity.id, spawnTimer);
    });
  }

  function handleRabbitHit(
    rabbitBase: number,
    includeComboBonus = true,
    isGolden = false,
  ) {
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
    soundPlayerRef.current.play(isGolden ? "goldenHit" : "rabbitHit");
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

  function generateGoldenTriggers(phaseDurationMs: number): number[] {
    const count = randomRef.current.nextInt(
      GOLDEN_RABBIT_CONFIG.perRoundMin,
      GOLDEN_RABBIT_CONFIG.perRoundMax,
    );
    const earliest = GOLDEN_RABBIT_CONFIG.earliestOffsetMs;
    const latest = Math.max(
      earliest + 1,
      phaseDurationMs - GOLDEN_RABBIT_CONFIG.latestOffsetBeforeEndMs,
    );
    const triggers: number[] = [];
    for (let i = 0; i < count; i += 1) {
      triggers.push(randomRef.current.nextInt(earliest, latest));
    }
    return triggers.sort((a, b) => a - b);
  }

  function hitPhase1Entity(entityId: string) {
    const entity = phase1SlotsRef.current.find(
      (candidate) => candidate?.id === entityId,
    );
    if (!entity || entity.clicked) {
      return null;
    }

    clearEntityTimers(entityId);

    const rabbitBase = entity.isGolden
      ? SCORE_RULES.goldenRabbitBase
      : SCORE_RULES.phase1.rabbitBase;
    const hitResult =
      entity.type === "rabbit"
        ? handleRabbitHit(rabbitBase, true, entity.isGolden ?? false)
        : handleFoxHit(SCORE_RULES.phase1.foxPenalty);

    patchPhase1Entity(entityId, (currentEntity) => ({
      ...currentEntity,
      clicked: true,
      state: "hit",
    }));

    const fadeTimer = window.setTimeout(
      () => {
        patchPhase1Entity(entityId, (currentEntity) => ({
          ...currentEntity,
          state: "despawning",
        }));
      },
      Math.max(220, ENTITY_ANIMATION_MS.hit - 220),
    );

    const removeTimer = window.setTimeout(() => {
      removePhase1Entity(entityId);
    }, ENTITY_ANIMATION_MS.hit);

    addEntityTimer(entityId, fadeTimer);
    addEntityTimer(entityId, removeTimer);
    return {
      ...hitResult,
      type: entity.type,
      isGolden: entity.isGolden ?? false,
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

    const rabbitBase = entity.isGolden
      ? SCORE_RULES.goldenRabbitBase
      : SCORE_RULES.phase2.rabbitBase;
    const hitResult =
      entity.type === "rabbit"
        ? handleRabbitHit(rabbitBase, true, entity.isGolden ?? false)
        : handleFoxHit(SCORE_RULES.phase2.foxPenalty);

    patchPhase2Entity(entityId, (currentEntity) => ({
      ...currentEntity,
      clicked: true,
      state: "hit",
    }));

    const fadeTimer = window.setTimeout(
      () => {
        patchPhase2Entity(entityId, (currentEntity) => ({
          ...currentEntity,
          state: "despawning",
        }));
      },
      Math.max(220, ENTITY_ANIMATION_MS.hit - 220),
    );

    const removeTimer = window.setTimeout(() => {
      removePhase2Entity(entityId);
    }, ENTITY_ANIMATION_MS.hit);

    addEntityTimer(entityId, fadeTimer);
    addEntityTimer(entityId, removeTimer);
    return {
      ...hitResult,
      type: entity.type,
      isGolden: entity.isGolden ?? false,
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // 백그라운드 탭 → 복귀 시 phase 만료 즉시 판정 + 카운트다운 UI 갱신.
  // 백그라운드에서 setTimeout이 1Hz로 throttle되어 phase 전환이 늦어지는 것을 보정.
  const handleVisibilityResume = useCallback(() => {
    const phaseEndsAt = phaseEndsAtRef.current;
    if (phaseEndsAt == null) return;
    const now = Date.now();
    if (now >= phaseEndsAt) {
      // 이미 만료 — setTimeout이 throttle된 채 발화 못 한 상태. 즉시 발화.
      phaseExpireCallbackRef.current?.();
    } else {
      // 아직 진행 중 — UI만 즉시 정확한 값으로 갱신.
      setTimeRemainingMs(Math.max(0, phaseEndsAt - now));
    }
  }, []);
  useVisibilitySync(handleVisibilityResume);

  /* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */
  useEffect(() => {
    if (phase === "waiting") {
      clearIntervalTimer(countdownIntervalRef);
      clearTimer(phaseTimeoutRef);
      clearTimer(spawnLoopTimeoutRef);
      clearTimer(comboResetTimeoutRef);
      clearAnimationFrameTimer(entityLifecycleFrameRef);
      clearEntityTimers();
      return;
    }

    if (phase === "ready") {
      resetField();
      setMaxCombo(0);
      clearEntityTimers();
      clearTimer(spawnLoopTimeoutRef);
      const totalReadyMs =
        matchInfo?.readyDurationMs ?? READY_CONFIG.durationMs;
      const remainingReadyMs = matchConfigRef.current.readyDurationMs;
      soundPlayerRef.current.play("countdown", {
        skipMs: Math.max(0, totalReadyMs - remainingReadyMs),
      });
      startCountdown(remainingReadyMs, () => {
        setPhase("phase1");
      });
      return;
    }

    if (phase === "phase1") {
      resetField();
      clearEntityTimers();
      clearTimer(spawnLoopTimeoutRef);
      phase1GoldenTriggersRef.current = generateGoldenTriggers(
        matchConfigRef.current.phase1DurationMs,
      );
      startCountdown(matchConfigRef.current.phase1DurationMs, () => {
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
      soundPlayerRef.current.play("countdown");
      startCountdown(matchConfigRef.current.transitionDurationMs, () => {
        setPhase("phase2");
      });
      return;
    }

    if (phase === "phase2") {
      resetField();
      clearEntityTimers();
      clearTimer(spawnLoopTimeoutRef);
      phase2GoldenTriggersRef.current = generateGoldenTriggers(
        matchConfigRef.current.phase2DurationMs,
      );
      startCountdown(matchConfigRef.current.phase2DurationMs, () => {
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
  /* eslint-enable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */

  useEffect(() => {
    const soundPlayer = soundPlayerRef.current;
    return () => {
      clearIntervalTimer(countdownIntervalRef);
      clearTimer(phaseTimeoutRef);
      clearTimer(spawnLoopTimeoutRef);
      clearTimer(comboResetTimeoutRef);
      clearAnimationFrameTimer(entityLifecycleFrameRef);
      clearEntityTimers();
      soundPlayer.stopAll();
    };
  }, []);

  useEffect(() => {
    if (
      phase === "ready" ||
      phase === "phase1" ||
      phase === "transition" ||
      phase === "phase2"
    ) {
      soundPlayerRef.current.play("bgm", { loop: true, volume: 0.5 });
    } else if (phase === "finished" || phase === "waiting") {
      soundPlayerRef.current.stop("bgm");
    }
  }, [phase]);

  // 라운드 종료 시 localStorage 정리 — 다음 매치는 다른 scheduledStartAt → 다른 키.
  useEffect(() => {
    if (phase !== "finished" || !persistKey) return;
    try {
      localStorage.removeItem(persistKey);
    } catch {
      // silent
    }
  }, [phase, persistKey]);

  useEffect(() => {
    function handleSwing() {
      soundPlayerRef.current.play("hammerSwing");
    }
    window.addEventListener(HAMMER_SWING_EVENT, handleSwing);
    return () => {
      window.removeEventListener(HAMMER_SWING_EVENT, handleSwing);
    };
  }, []);

  useEffect(() => {
    if (!matchInfo || matchInfoAppliedRef.current) {
      return;
    }
    matchInfoAppliedRef.current = true;

    // 새로고침 재합류 — wall-clock 기준으로 현재 phase + 남은 시간 계산.
    // ready 끝 → phase1 끝 → transition 끝 → phase2 끝 누적 시각을 절대 ms로 비교.
    // App level useServerClock의 frozen offset 적용한 nowFn — 현재 BE 시각 추정.
    const elapsed = nowFn() - matchInfo.scheduledStartAt;
    const readyEnd = matchInfo.readyDurationMs;
    const phase1End = readyEnd + matchInfo.phase1DurationMs;
    const transitionEnd = phase1End + matchInfo.transitionDurationMs;
    const phase2End = transitionEnd + matchInfo.phase2DurationMs;

    let initialPhase: GamePhase;
    let readyRemaining: number;
    let phase1Remaining: number;
    let transitionRemaining: number;
    let phase2Remaining: number;

    if (elapsed < readyEnd) {
      // ready 진행 중 (정상 mount 또는 ready 중간 재합류)
      initialPhase = "ready";
      readyRemaining = readyEnd - elapsed;
      phase1Remaining = matchInfo.phase1DurationMs;
      transitionRemaining = matchInfo.transitionDurationMs;
      phase2Remaining = matchInfo.phase2DurationMs;
    } else if (elapsed < phase1End) {
      // phase1 진행 중 — 새로고침 재합류
      initialPhase = "phase1";
      readyRemaining = 0;
      phase1Remaining = phase1End - elapsed;
      transitionRemaining = matchInfo.transitionDurationMs;
      phase2Remaining = matchInfo.phase2DurationMs;
    } else if (elapsed < transitionEnd) {
      initialPhase = "transition";
      readyRemaining = 0;
      phase1Remaining = 0;
      transitionRemaining = transitionEnd - elapsed;
      phase2Remaining = matchInfo.phase2DurationMs;
    } else if (elapsed < phase2End) {
      initialPhase = "phase2";
      readyRemaining = 0;
      phase1Remaining = 0;
      transitionRemaining = 0;
      phase2Remaining = phase2End - elapsed;
    } else {
      // 이미 종료 시각 지남 — BE END가 곧 도착. 즉시 finished로.
      initialPhase = "finished";
      readyRemaining = 0;
      phase1Remaining = 0;
      transitionRemaining = 0;
      phase2Remaining = 0;
    }

    matchConfigRef.current = {
      readyDurationMs: readyRemaining,
      phase1DurationMs: phase1Remaining,
      transitionDurationMs: transitionRemaining,
      phase2DurationMs: phase2Remaining,
    };

    randomRef.current = createSeededRandom(matchInfo.seed);

    if (phaseRef.current === "waiting") {
      setPhase(initialPhase);
    }
  }, [matchInfo]);

  let overlay: PhaseOverlayContent | null = null;

  if (phase === "waiting") {
    overlay = {
      title: "서버 연결 중",
      message: "매치 시작 신호를 기다리는 중입니다...",
    };
  } else if (phase === "ready") {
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
