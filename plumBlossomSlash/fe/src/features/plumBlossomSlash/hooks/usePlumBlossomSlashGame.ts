import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { RefObject } from "react";
import {
  GAME_SESSION,
  PLUM_BLOSSOM_WORLD,
  READY_SEQUENCE,
  REALM_MILESTONES,
  SCORE_RULES,
} from "../config";
import {
  buildRankingBoard,
  clamp,
  getAccuracyBonus,
  getAccuracyLabel,
  getAccuracyTier,
  getCurrentRealm,
  getMovementSpeed,
  getPlatformBounds,
  getReadyDisplay,
  getSpawnDelay,
  getStatusLine,
  lerp,
  nextEntityId,
} from "../utils";
import type {
  AccuracyTier,
  ActivePlatformMotionState,
  CenterBanner,
  CutPieceEntity,
  DiscipleMotionState,
  DisciplePose,
  FloatingText,
  PetalParticle,
  PlatformEntity,
  PlumBlossomSlashModuleProps,
  PlumBlossomSlashResult,
  PlumBlossomSlashSnapshot,
  RankingParticipant,
  SlashEffect,
} from "../types";

interface GameRuntime {
  playerName: string;
  rankingSeed: PlumBlossomSlashModuleProps["rankingSeed"];
  status: PlumBlossomSlashSnapshot["status"];
  score: number;
  floor: number;
  readyEndsAt: number;
  sessionEndsAt: number | null;
  focusY: number;
  platforms: PlatformEntity[];
  activePlatform: PlatformEntity | null;
  cutPieces: CutPieceEntity[];
  petals: PetalParticle[];
  floatingTexts: FloatingText[];
  slashEffect: SlashEffect | null;
  centerBanner: CenterBanner | null;
  disciple: DisciplePose;
  flashTone: "perfect" | "failure" | null;
  flashUntil: number;
  nextSpawnAt: number | null;
  resolveUntil: number | null;
  gameOverAt: number | null;
  resultAt: number | null;
  lastSuccessAt: number;
  bestScore: number;
  bestFloor: number;
  bestLastSuccessAt: number;
  spawnDirection: 1 | -1;
  rank: number;
  rankingBoard: RankingParticipant[];
  result: PlumBlossomSlashResult | null;
}

function getActivePlatformMotionState(
  runtime: GameRuntime,
): ActivePlatformMotionState | null {
  if (!runtime.activePlatform) {
    return null;
  }

  return {
    id: runtime.activePlatform.id,
    state: runtime.activePlatform.state,
    centerX: runtime.activePlatform.centerX,
    y: runtime.activePlatform.y,
    width: runtime.activePlatform.width,
    height: runtime.activePlatform.height,
    textureOffset: runtime.activePlatform.textureOffset,
    textureSpan: runtime.activePlatform.textureSpan,
    focusY: runtime.focusY,
    createdAt: runtime.activePlatform.createdAt,
    velocityX: runtime.activePlatform.velocityX ?? 0,
    boundsMinX: runtime.activePlatform.boundsMinX ?? 0,
    boundsMaxX: runtime.activePlatform.boundsMaxX ?? 0,
  };
}

function getDiscipleMotionState(runtime: GameRuntime): DiscipleMotionState {
  return {
    ...runtime.disciple,
    focusY: runtime.focusY,
  };
}

function nowMs() {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function getDiscipleSlashDuration() {
  return (
    PLUM_BLOSSOM_WORLD.discipleSlashReadyDuration +
    PLUM_BLOSSOM_WORLD.discipleSlashStartDuration +
    PLUM_BLOSSOM_WORLD.discipleSlashMainDuration
  );
}


function updateRankingState(runtime: GameRuntime) {
  runtime.rankingBoard = buildRankingBoard(
    runtime.rankingSeed,
    runtime.bestScore,
    runtime.bestFloor,
    runtime.bestLastSuccessAt,
    runtime.playerName,
  );
  runtime.rank =
    runtime.rankingBoard.find((entry) => entry.isCurrentPlayer)?.rank ?? 0;
}

function createBasePlatform(now: number): PlatformEntity {
  return {
    id: nextEntityId("base"),
    kind: "basePlatform",
    state: "stacked",
    centerX: PLUM_BLOSSOM_WORLD.width / 2,
    y: PLUM_BLOSSOM_WORLD.baseY,
    width: PLUM_BLOSSOM_WORLD.basePlatformWidth,
    height: PLUM_BLOSSOM_WORLD.platformHeight,
    textureOffset: 0,
    textureSpan: 1,
    createdAt: now,
  };
}

function createDisciplePose(
  basePlatform: PlatformEntity,
  time: number,
): DisciplePose {
  return {
    x: basePlatform.centerX + PLUM_BLOSSOM_WORLD.playerDepthOffset,
    y: basePlatform.y + basePlatform.height + PLUM_BLOSSOM_WORLD.playerLift,
    rotation: 0,
    fallVelocity: 0,
    fallAngularVelocity: 0,
    state: "idle",
    stateSince: time,
  };
}

function resetAttemptState(
  runtime: GameRuntime,
  time: number,
  status: GameRuntime["status"],
) {
  const basePlatform = createBasePlatform(time);
  runtime.status = status;
  runtime.score = 0;
  runtime.floor = 0;
  runtime.focusY = 0;
  runtime.platforms = [basePlatform];
  runtime.activePlatform = null;
  runtime.cutPieces = [];
  runtime.petals = [];
  runtime.floatingTexts = [];
  runtime.slashEffect = null;
  runtime.centerBanner = null;
  runtime.disciple = createDisciplePose(basePlatform, time);
  runtime.flashTone = null;
  runtime.flashUntil = 0;
  runtime.nextSpawnAt = null;
  runtime.resolveUntil = null;
  runtime.gameOverAt = null;
  runtime.resultAt = null;
  runtime.lastSuccessAt = 0;
  runtime.spawnDirection = 1;
  runtime.result = null;
  runtime.readyEndsAt =
    status === "ready" ? time + READY_SEQUENCE.totalDuration : time;
}

function isRunBetter(
  score: number,
  floor: number,
  lastSuccessAt: number,
  runtime: GameRuntime,
) {
  if (score !== runtime.bestScore) {
    return score > runtime.bestScore;
  }
  if (floor !== runtime.bestFloor) {
    return floor > runtime.bestFloor;
  }
  return lastSuccessAt > runtime.bestLastSuccessAt;
}

function syncBestRun(runtime: GameRuntime) {
  if (
    !isRunBetter(runtime.score, runtime.floor, runtime.lastSuccessAt, runtime)
  ) {
    return;
  }

  runtime.bestScore = runtime.score;
  runtime.bestFloor = runtime.floor;
  runtime.bestLastSuccessAt = runtime.lastSuccessAt;
  updateRankingState(runtime);
}

function restartAttempt(runtime: GameRuntime, time: number) {
  const sessionEndsAt = runtime.sessionEndsAt;
  resetAttemptState(runtime, time, "playing");
  runtime.sessionEndsAt = sessionEndsAt;
  spawnActivePlatform(runtime, time);
}

function finalizeSession(runtime: GameRuntime) {
  runtime.status = "result";
  runtime.activePlatform = null;
  runtime.resolveUntil = null;
  runtime.resultAt = null;
  runtime.centerBanner = null;
  runtime.flashTone = null;
  runtime.result = {
    score: runtime.bestScore,
    floor: runtime.bestFloor,
    realm: getCurrentRealm(runtime.bestFloor),
    lastSuccessAt: runtime.bestLastSuccessAt,
    platformPayload: {
      type: "END_MINIGAME",
      payload: {
        score: runtime.bestScore,
      },
    },
  };
  updateRankingState(runtime);
}

function createInitialRuntime(
  playerName: string,
  rankingSeed: PlumBlossomSlashModuleProps["rankingSeed"],
  createdAt: number,
): GameRuntime {
  const runtime: GameRuntime = {
    playerName,
    rankingSeed,
    status: "ready",
    score: 0,
    floor: 0,
    readyEndsAt: createdAt + READY_SEQUENCE.totalDuration,
    sessionEndsAt: null,
    focusY: 0,
    platforms: [],
    activePlatform: null,
    cutPieces: [],
    petals: [],
    floatingTexts: [],
    slashEffect: null,
    centerBanner: null,
    disciple: {
      x: 0,
      y: 0,
      rotation: 0,
      fallVelocity: 0,
      fallAngularVelocity: 0,
      state: "idle",
      stateSince: createdAt,
    },
    flashTone: null,
    flashUntil: 0,
    nextSpawnAt: null,
    resolveUntil: null,
    gameOverAt: null,
    resultAt: null,
    lastSuccessAt: 0,
    bestScore: 0,
    bestFloor: 0,
    bestLastSuccessAt: 0,
    spawnDirection: 1,
    rank: 1,
    rankingBoard: [],
    result: null,
  };

  resetAttemptState(runtime, createdAt, "ready");
  updateRankingState(runtime);
  return runtime;
}

function makeSnapshot(
  runtime: GameRuntime,
  time: number,
): PlumBlossomSlashSnapshot {
  const flashProgress =
    runtime.flashTone && runtime.flashUntil > time
      ? clamp(
          (runtime.flashUntil - time) / PLUM_BLOSSOM_WORLD.perfectFlashDuration,
          0,
          1,
        )
      : 0;

  const realm = getCurrentRealm(runtime.floor);
  const bestRealm = getCurrentRealm(runtime.bestFloor);
  const timeLeftMs = runtime.sessionEndsAt
    ? Math.max(runtime.sessionEndsAt - time, 0)
    : GAME_SESSION.durationMs;
  return {
    status: runtime.status,
    score: runtime.score,
    floor: runtime.floor,
    realm,
    bestScore: runtime.bestScore,
    bestFloor: runtime.bestFloor,
    bestRealm,
    rank: runtime.rank,
    timeLeftMs,
    readyDisplay: getReadyDisplay(Math.max(runtime.readyEndsAt - time, 0)),
    statusLine: getStatusLine(runtime.floor),
    tooltipForcedOpen: runtime.status === "ready",
    focusY: runtime.focusY,
    platforms: runtime.platforms.map((platform) => ({ ...platform })),
    activePlatform: runtime.activePlatform
      ? { ...runtime.activePlatform }
      : null,
    cutPieces: runtime.cutPieces.map((piece) => ({ ...piece })),
    petals: runtime.petals.map((petal) => ({ ...petal })),
    floatingTexts: runtime.floatingTexts.map((text) => ({ ...text })),
    slashEffect: runtime.slashEffect ? { ...runtime.slashEffect } : null,
    centerBanner: runtime.centerBanner ? { ...runtime.centerBanner } : null,
    flashTone: runtime.flashTone,
    flashProgress,
    disciple: { ...runtime.disciple },
    rankingBoard: runtime.rankingBoard,
    result: runtime.result ? { ...runtime.result } : null,
  };
}

function getTopPlatform(runtime: GameRuntime) {
  return runtime.platforms[runtime.platforms.length - 1];
}

function setDiscipleAbove(
  runtime: GameRuntime,
  platform: PlatformEntity,
  time: number,
) {
  runtime.disciple.x = platform.centerX + PLUM_BLOSSOM_WORLD.playerDepthOffset;
  runtime.disciple.y =
    platform.y + platform.height + PLUM_BLOSSOM_WORLD.playerLift;
  runtime.disciple.rotation = 0;
  if (runtime.disciple.state === "idle") {
    runtime.disciple.state = "idle";
    runtime.disciple.stateSince = time;
  }
}

function spawnActivePlatform(runtime: GameRuntime, time: number) {
  const topPlatform = getTopPlatform(runtime);
  const direction = (runtime.spawnDirection * -1) as 1 | -1;
  const width = topPlatform.width;
  const bounds = getPlatformBounds(width, topPlatform.centerX);
  const widthRatio = Math.max(
    0.5,
    Math.min(1, width / PLUM_BLOSSOM_WORLD.basePlatformWidth),
  );
  runtime.spawnDirection = direction;
  runtime.activePlatform = {
    id: nextEntityId("active"),
    kind: "activePlatform",
    state: "spawning",
    centerX: direction > 0 ? bounds.minX : bounds.maxX,
    y: topPlatform.y + topPlatform.height,
    width,
    height: PLUM_BLOSSOM_WORLD.platformHeight,
    textureOffset: topPlatform.textureOffset,
    textureSpan: topPlatform.textureSpan,
    createdAt: time,
    velocityX: getMovementSpeed(runtime.floor) * direction * widthRatio,
    boundsMinX: bounds.minX,
    boundsMaxX: bounds.maxX,
  };
  runtime.nextSpawnAt = null;
}

function spawnFloatingText(
  runtime: GameRuntime,
  x: number,
  y: number,
  title: string,
  subtitle: string | undefined,
  tone: FloatingText["tone"],
  duration = 920,
  accent?: AccuracyTier,
) {
  runtime.floatingTexts.push({
    id: nextEntityId("float"),
    x,
    y,
    title,
    subtitle,
    tone,
    accent,
    createdAt: nowMs(),
    duration,
  });
}

function spawnPetals(
  runtime: GameRuntime,
  x: number,
  y: number,
  amount: number,
  speedBoost = 1,
) {
  const createdAt = nowMs();
  for (let index = 0; index < amount; index += 1) {
    const angle = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
    const speed = (160 + Math.random() * 160) * speedBoost;
    runtime.petals.push({
      id: nextEntityId("petal"),
      x,
      y,
      size: 8 + Math.random() * 8,
      rotation: Math.random() * 360,
      spin: -120 + Math.random() * 240,
      velocityX: Math.cos(angle) * speed,
      velocityY: 80 + Math.sin(angle) * speed,
      createdAt,
      duration: 1200 + Math.random() * 480,
    });
  }
}

function createCutPiece(
  activePlatform: PlatformEntity,
  overlapLeft: number,
  overlapRight: number,
  time: number,
): CutPieceEntity | null {
  const activeLeft = activePlatform.centerX - activePlatform.width / 2;
  const activeRight = activePlatform.centerX + activePlatform.width / 2;

  if (activeRight > overlapRight) {
    const cutWidth = activeRight - overlapRight;
    if (cutWidth <= 2) {
      return null;
    }

    return {
      id: nextEntityId("cut"),
      kind: "cutPiece",
      state: "falling",
      centerX: overlapRight + cutWidth / 2,
      y: activePlatform.y,
      width: cutWidth,
      height: activePlatform.height,
      textureOffset:
        activePlatform.textureOffset +
        activePlatform.textureSpan *
          ((overlapRight - activeLeft) / activePlatform.width),
      textureSpan:
        activePlatform.textureSpan * (cutWidth / activePlatform.width),
      createdAt: time,
      rotation: 0,
      angularVelocity: 80 + Math.random() * 90,
      velocityX: 50 + Math.random() * 110,
      velocityY: 40 + Math.random() * 60,
    };
  }

  const cutWidth = overlapLeft - activeLeft;
  if (cutWidth <= 2) {
    return null;
  }

  return {
    id: nextEntityId("cut"),
    kind: "cutPiece",
    state: "falling",
    centerX: overlapLeft - cutWidth / 2,
    y: activePlatform.y,
    width: cutWidth,
    height: activePlatform.height,
    textureOffset: activePlatform.textureOffset,
    textureSpan: activePlatform.textureSpan * (cutWidth / activePlatform.width),
    createdAt: time,
    rotation: 0,
    angularVelocity: -(80 + Math.random() * 90),
    velocityX: -(50 + Math.random() * 110),
    velocityY: 40 + Math.random() * 60,
  };
}

function resolveFailure(
  runtime: GameRuntime,
  time: number,
  activePlatform: PlatformEntity,
) {
  runtime.status = "gameOver";
  runtime.gameOverAt = time;
  runtime.resultAt = time + GAME_SESSION.gameOverHoldMs;
  runtime.flashTone = "failure";
  runtime.flashUntil = time + PLUM_BLOSSOM_WORLD.failureDuration * 0.45;
  runtime.centerBanner = null;
  runtime.slashEffect = null;
  runtime.activePlatform = null;
  runtime.resolveUntil = null;
  runtime.disciple.state = "falling";
  runtime.disciple.stateSince = time;
  runtime.disciple.rotation = 0;
  runtime.disciple.fallVelocity = 520;
  runtime.disciple.fallAngularVelocity = (activePlatform.velocityX ?? 0) >= 0 ? 200 : -200;
}

function syncActivePlatformAt(platform: PlatformEntity, time: number) {
  const speed = Math.abs(platform.velocityX ?? 0);
  if (
    platform.boundsMinX === undefined ||
    platform.boundsMaxX === undefined ||
    speed <= 0
  ) {
    return;
  }
  const span = platform.boundsMaxX - platform.boundsMinX;
  if (span <= 0) return;

  const halfDuration = (span / speed) * 1000;
  const fullCycle = halfDuration * 2;
  const elapsed = time - platform.createdAt;
  const cycle = ((elapsed % fullCycle) + fullCycle) % fullCycle;
  const isFirstHalf = cycle < halfDuration;
  const phaseProgress = isFirstHalf
    ? cycle / halfDuration
    : 1 - (cycle - halfDuration) / halfDuration;

  const startsAtMinX = (platform.velocityX ?? 0) > 0;
  platform.centerX = startsAtMinX
    ? platform.boundsMinX + phaseProgress * span
    : platform.boundsMaxX - phaseProgress * span;

  const movingPositive = startsAtMinX === isFirstHalf;
  platform.velocityX = speed * (movingPositive ? 1 : -1);
}

function getAccuracyPopupX(
  activePlatform: PlatformEntity,
  previousPlatform: PlatformEntity,
) {
  const incomingFromRight = (activePlatform.velocityX ?? 0) < 0;
  const sideOffset = Math.max(previousPlatform.width * 0.95, 220);
  const targetX =
    previousPlatform.centerX + (incomingFromRight ? sideOffset : -sideOffset);
  return clamp(targetX, 160, PLUM_BLOSSOM_WORLD.width - 160);
}

function resolveSlash(runtime: GameRuntime, time: number) {
  const activePlatform = runtime.activePlatform;
  const previousPlatform = getTopPlatform(runtime);
  if (!activePlatform || runtime.status !== "playing") {
    return;
  }

  syncActivePlatformAt(activePlatform, time);
  activePlatform.state = "resolving";
  runtime.resolveUntil = time + PLUM_BLOSSOM_WORLD.settleDuration;
  runtime.disciple.state = "slash";
  runtime.disciple.stateSince = time;

  const previousLeft = previousPlatform.centerX - previousPlatform.width / 2;
  const previousRight = previousPlatform.centerX + previousPlatform.width / 2;
  const activeLeft = activePlatform.centerX - activePlatform.width / 2;
  const activeRight = activePlatform.centerX + activePlatform.width / 2;
  const overlapLeft = Math.max(previousLeft, activeLeft);
  const overlapRight = Math.min(previousRight, activeRight);
  const overlapWidth = Math.max(0, overlapRight - overlapLeft);
  const overlapRatio =
    overlapWidth > 0 ? overlapWidth / previousPlatform.width : 0;
  const accuracyTier = getAccuracyTier(overlapRatio);

  runtime.slashEffect = null;

  if (accuracyTier === "miss") {
    resolveFailure(runtime, time, activePlatform);
    return;
  }

  let resolvedWidth = overlapWidth;
  let resolvedCenterX = (overlapLeft + overlapRight) / 2;
  let resolvedTextureOffset =
    activePlatform.textureOffset +
    activePlatform.textureSpan *
      ((overlapLeft - activeLeft) / activePlatform.width);
  let resolvedTextureSpan =
    activePlatform.textureSpan * (overlapWidth / activePlatform.width);

  if (accuracyTier === "manrihyang") {
    resolvedWidth = previousPlatform.width;
    resolvedCenterX = previousPlatform.centerX;
    resolvedTextureOffset = previousPlatform.textureOffset;
    resolvedTextureSpan = previousPlatform.textureSpan;
    runtime.flashTone = "perfect";
    runtime.flashUntil = time + PLUM_BLOSSOM_WORLD.perfectFlashDuration;
  }

  const stackedPlatform: PlatformEntity = {
    id: nextEntityId("stacked"),
    kind: "stackedPlatform",
    state: "stacked",
    centerX: resolvedCenterX,
    y: previousPlatform.y + previousPlatform.height,
    width: resolvedWidth,
    height: activePlatform.height,
    textureOffset: resolvedTextureOffset,
    textureSpan: resolvedTextureSpan,
    createdAt: time,
  };

  runtime.platforms.push(stackedPlatform);
  runtime.floor += 1;
  runtime.lastSuccessAt = time;
  runtime.score += SCORE_RULES.baseScore + getAccuracyBonus(accuracyTier);
  syncBestRun(runtime);
  runtime.nextSpawnAt = time + getSpawnDelay(runtime.floor);
  runtime.activePlatform = null;
  runtime.resolveUntil = time + PLUM_BLOSSOM_WORLD.settleDuration;
  setDiscipleAbove(runtime, stackedPlatform, time);

  const accuracyLabel = getAccuracyLabel(accuracyTier);
  const accuracyPopupX = getAccuracyPopupX(activePlatform, previousPlatform);
  spawnFloatingText(
    runtime,
    resolvedCenterX,
    stackedPlatform.y + 38,
    `+${SCORE_RULES.baseScore}`,
    undefined,
    "score",
  );
  if (accuracyTier !== "normal") {
    spawnFloatingText(
      runtime,
      accuracyPopupX,
      stackedPlatform.y + 92,
      accuracyLabel,
      getAccuracyBonus(accuracyTier) > 0
        ? `+${getAccuracyBonus(accuracyTier)}`
        : undefined,
      accuracyTier === "manrihyang" ? "realm" : "accuracy",
      1450,
      accuracyTier,
    );
  }
  const milestone = REALM_MILESTONES.find(
    (entry) => entry.floor === runtime.floor,
  );
  if (milestone) {
    runtime.centerBanner = {
      id: nextEntityId("banner"),
      title: milestone.title,
      subtitle: milestone.subtitle,
      tone: "realm",
      createdAt: time,
      duration: 1150,
    };
  }
}

function updateActivePlatform(
  runtime: GameRuntime,
  _deltaSeconds: number,
  time: number,
) {
  const activePlatform = runtime.activePlatform;
  if (!activePlatform) {
    return;
  }

  if (
    activePlatform.state === "spawning" &&
    time - activePlatform.createdAt >= PLUM_BLOSSOM_WORLD.activeFadeDuration
  ) {
    activePlatform.state = "moving";
  }
}

function updateCutPieces(
  runtime: GameRuntime,
  deltaSeconds: number,
  time: number,
) {
  runtime.cutPieces = runtime.cutPieces
    .map((piece) => {
      const nextVelocityY =
        piece.velocityY - PLUM_BLOSSOM_WORLD.gravity * deltaSeconds;
      return {
        ...piece,
        centerX: piece.centerX + (piece.velocityX ?? 0) * deltaSeconds,
        y: piece.y + nextVelocityY * deltaSeconds,
        velocityY: nextVelocityY,
        rotation: piece.rotation + piece.angularVelocity * deltaSeconds,
      };
    })
    .filter(
      (piece) =>
        piece.y > runtime.focusY - 260 && time - piece.createdAt < 1800,
    );
}

function updatePetals(
  runtime: GameRuntime,
  deltaSeconds: number,
  time: number,
) {
  runtime.petals = runtime.petals
    .map((petal) => {
      const age = time - petal.createdAt;
      const lifeProgress = clamp(age / petal.duration, 0, 1);
      const nextVelocityY =
        petal.velocityY - PLUM_BLOSSOM_WORLD.petalGravity * deltaSeconds;
      return {
        ...petal,
        x: petal.x + petal.velocityX * deltaSeconds,
        y: petal.y + nextVelocityY * deltaSeconds,
        velocityY: nextVelocityY,
        rotation: petal.rotation + petal.spin * deltaSeconds,
        size: petal.size * (1 - lifeProgress * 0.35),
      };
    })
    .filter((petal) => time - petal.createdAt < petal.duration);
}

function updateFloatingTexts(
  runtime: GameRuntime,
  deltaSeconds: number,
  time: number,
) {
  runtime.floatingTexts = runtime.floatingTexts
    .map((text) => ({
      ...text,
      y: text.y + 28 * deltaSeconds,
    }))
    .filter((text) => time - text.createdAt < text.duration);
}

function updateDisciple(
  runtime: GameRuntime,
  deltaSeconds: number,
  time: number,
) {
  if (
    runtime.disciple.state === "slash" &&
    time - runtime.disciple.stateSince >= getDiscipleSlashDuration()
  ) {
    runtime.disciple.state = "recover";
    runtime.disciple.stateSince = time;
  } else if (
    runtime.disciple.state === "recover" &&
    time - runtime.disciple.stateSince >=
      PLUM_BLOSSOM_WORLD.discipleSlashFinishDuration
  ) {
    runtime.disciple.state = "idle";
    runtime.disciple.stateSince = time;
  } else if (runtime.disciple.state === "falling") {
    runtime.disciple.fallVelocity += PLUM_BLOSSOM_WORLD.gravity * deltaSeconds;
    runtime.disciple.y -= runtime.disciple.fallVelocity * deltaSeconds;
    runtime.disciple.rotation += runtime.disciple.fallAngularVelocity * deltaSeconds;
  }
}

function updateCamera(runtime: GameRuntime, deltaSeconds: number) {
  const topPlatform = getTopPlatform(runtime);
  const targetFocus = Math.max(
    0,
    topPlatform.y - PLUM_BLOSSOM_WORLD.cameraLead,
  );
  runtime.focusY = lerp(
    runtime.focusY,
    targetFocus,
    Math.min(deltaSeconds * PLUM_BLOSSOM_WORLD.cameraSmoothing, 1),
  );
}

function updateTransientEffects(runtime: GameRuntime, time: number) {
  if (
    runtime.centerBanner &&
    time - runtime.centerBanner.createdAt >= runtime.centerBanner.duration
  ) {
    runtime.centerBanner = null;
  }
  if (
    runtime.slashEffect &&
    time - runtime.slashEffect.createdAt >= runtime.slashEffect.duration
  ) {
    runtime.slashEffect = null;
  }
  if (runtime.flashTone && time >= runtime.flashUntil) {
    runtime.flashTone = null;
  }
}

function stepRuntime(runtime: GameRuntime, time: number, deltaSeconds: number) {
  if (runtime.status === "ready") {
    if (time >= runtime.readyEndsAt) {
      runtime.status = "playing";
      runtime.sessionEndsAt = time + GAME_SESSION.durationMs;
      runtime.centerBanner = null;
      spawnActivePlatform(runtime, time);
    }
    updateCamera(runtime, deltaSeconds);
    updateTransientEffects(runtime, time);
    return;
  }

  updatePetals(runtime, deltaSeconds, time);
  updateCutPieces(runtime, deltaSeconds, time);
  updateFloatingTexts(runtime, deltaSeconds, time);
  updateDisciple(runtime, deltaSeconds, time);
  updateTransientEffects(runtime, time);

  if (runtime.status === "playing") {
    updateCamera(runtime, deltaSeconds);
    updateActivePlatform(runtime, deltaSeconds, time);

    if (runtime.resolveUntil && time >= runtime.resolveUntil) {
      runtime.resolveUntil = null;
    }

    if (
      !runtime.activePlatform &&
      !runtime.resolveUntil &&
      runtime.nextSpawnAt &&
      time >= runtime.nextSpawnAt
    ) {
      spawnActivePlatform(runtime, time);
    }
  }

  if (runtime.sessionEndsAt && time >= runtime.sessionEndsAt) {
    finalizeSession(runtime);
    return;
  }

  if (
    runtime.status === "gameOver" &&
    runtime.resultAt &&
    time >= runtime.resultAt
  ) {
    syncBestRun(runtime);
    if (runtime.sessionEndsAt && time < runtime.sessionEndsAt) {
      restartAttempt(runtime, time);
    } else {
      finalizeSession(runtime);
    }
  }
}

export function usePlumBlossomSlashGame({
  onFinish,
  playerName = "나",
  rankingSeed,
  renderTickRef,
}: PlumBlossomSlashModuleProps & {
  renderTickRef?: RefObject<(() => void) | null>;
}) {
  const runtimeRef = useRef<GameRuntime>(
    createInitialRuntime(playerName, rankingSeed, nowMs()),
  );
  const activePlatformMotionRef = useRef<ActivePlatformMotionState | null>(
    getActivePlatformMotionState(runtimeRef.current),
  );
  const discipleMotionRef = useRef<DiscipleMotionState>(
    getDiscipleMotionState(runtimeRef.current),
  );
  const [snapshot, setSnapshot] = useState<PlumBlossomSlashSnapshot>(() =>
    makeSnapshot(runtimeRef.current, nowMs()),
  );
  const finishNotifiedRef = useRef(false);

  const refreshSnapshot = useEffectEvent((time: number) => {
    activePlatformMotionRef.current = getActivePlatformMotionState(
      runtimeRef.current,
    );
    discipleMotionRef.current = getDiscipleMotionState(runtimeRef.current);
    setSnapshot(makeSnapshot(runtimeRef.current, time));
  });

  const notifyFinish = useEffectEvent((result: PlumBlossomSlashResult) => {
    onFinish?.(result);
  });

  const handleSlash = useEffectEvent(() => {
    const runtime = runtimeRef.current;
    if (
      runtime.status !== "playing" ||
      !runtime.activePlatform ||
      runtime.activePlatform.state === "resolving" ||
      runtime.resolveUntil
    ) {
      return;
    }

    resolveSlash(runtime, nowMs());
    refreshSnapshot(nowMs());
  });

  useEffect(() => {
    let animationFrame = 0;
    let previousTime = nowMs();
    let lastSnapshotAt = 0;
    const SNAPSHOT_INTERVAL = 1000 / 30;

    const frame = (time: number) => {
      const runtime = runtimeRef.current;
      const deltaSeconds = Math.min((time - previousTime) / 1000, 1 / 24);
      previousTime = time;
      stepRuntime(runtime, time, deltaSeconds);
      activePlatformMotionRef.current = getActivePlatformMotionState(runtime);
      discipleMotionRef.current = getDiscipleMotionState(runtime);
      renderTickRef?.current?.();
      if (time - lastSnapshotAt >= SNAPSHOT_INTERVAL) {
        refreshSnapshot(time);
        lastSnapshotAt = time;
      }
      animationFrame = window.requestAnimationFrame(frame);
    };

    animationFrame = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(animationFrame);
    };
  }, [refreshSnapshot]);

  useEffect(() => {
    if (
      snapshot.status === "result" &&
      snapshot.result &&
      !finishNotifiedRef.current
    ) {
      finishNotifiedRef.current = true;
      notifyFinish(snapshot.result);
    }
  }, [notifyFinish, snapshot.result, snapshot.status]);

  return {
    snapshot,
    handleSlash,
    activePlatformMotionRef,
    discipleMotionRef,
  };
}

