import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { useVisibilitySync } from "../../../hooks/useVisibilitySync";
import { PLUM_BLOSSOM_SOUNDS } from "../assets";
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
  DiscipleMotionState,
  DisciplePose,
  FloatingText,
  PlatformEntity,
  PlumBlossomSlashModuleProps,
  PlumBlossomSlashResult,
  PlumBlossomSlashSnapshot,
  RankingParticipant,
} from "../types";

interface GameRuntime {
  playerName: string;
  liveRanking: RankingParticipant[] | null;
  status: PlumBlossomSlashSnapshot["status"];
  score: number;
  floor: number;
  readyEndsAt: number;
  sessionEndsAt: number | null;
  focusY: number;
  platforms: PlatformEntity[];
  activePlatform: PlatformEntity | null;
  floatingTexts: FloatingText[];
  centerBanner: CenterBanner | null;
  disciple: DisciplePose;
  flashTone: "perfect" | "failure" | "realm" | null;
  flashUntil: number;
  nextSpawnAt: number | null;
  resolveUntil: number | null;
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

/**
 * BE의 RANKING_UPDATE는 result 단계에서 일부 플레이어(예: 아직 플레이 중인 사람들)만
 * 담겨오는 경우가 있어 단순 교체하면 보드가 축소되는 시각적 버그가 생긴다.
 *
 * 닉네임 기준으로 prev + next를 merge — next가 같은 닉네임을 포함하면 최신값으로 덮어씀,
 * next에 없는 옛 항목은 그대로 유지. 그 후 점수 → floor → lastSuccessAt 순 PLUM 타이브레이커로
 * 정렬하고 1224 재랭킹.
 *
 * 결과: 늦게 끝난 플레이어의 최종 점수가 갱신되면서도 보드 인원수는 줄지 않음.
 */
function mergeLiveRanking(
  prev: RankingParticipant[] | null,
  next: RankingParticipant[] | null,
): RankingParticipant[] | null {
  if (!next || next.length === 0) return prev;
  if (!prev || prev.length === 0) return next;

  const byNick = new Map<string, RankingParticipant>();
  for (const p of prev) byNick.set(p.nickname, p);
  for (const n of next) byNick.set(n.nickname, n);

  const sorted = Array.from(byNick.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.floor !== a.floor) return b.floor - a.floor;
    return b.lastSuccessAt - a.lastSuccessAt;
  });

  // 1224 ranking — 동점은 같은 등수, 다음 등수는 인원만큼 점프.
  let currentRank = 0;
  let prevScore = Number.POSITIVE_INFINITY;
  return sorted.map((entry, i) => {
    if (entry.score < prevScore) {
      currentRank = i + 1;
      prevScore = entry.score;
    }
    return { ...entry, rank: currentRank };
  });
}

function updateRankingState(runtime: GameRuntime) {
  if (runtime.liveRanking) {
    runtime.rankingBoard = runtime.liveRanking;
    runtime.rank =
      runtime.liveRanking.find((entry) => entry.isCurrentPlayer)?.rank ?? 0;
    return;
  }
  runtime.rankingBoard = buildRankingBoard(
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
  runtime.floatingTexts = [];
  runtime.centerBanner = null;
  runtime.disciple = createDisciplePose(basePlatform, time);
  runtime.flashTone = null;
  runtime.flashUntil = 0;
  runtime.nextSpawnAt = null;
  runtime.resolveUntil = null;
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
  createdAt: number,
  readyEndsAt: number,
): GameRuntime {
  const runtime: GameRuntime = {
    playerName,
    liveRanking: null,
    status: "ready",
    score: 0,
    floor: 0,
    readyEndsAt: createdAt + READY_SEQUENCE.totalDuration,
    sessionEndsAt: null,
    focusY: 0,
    platforms: [],
    activePlatform: null,
    floatingTexts: [],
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
  runtime.readyEndsAt = readyEndsAt;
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
    bestLastSuccessAt: runtime.bestLastSuccessAt,
    lastSuccessAt: runtime.lastSuccessAt,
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
    floatingTexts: runtime.floatingTexts.map((text) => ({ ...text })),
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

function resolveFailure(
  runtime: GameRuntime,
  time: number,
  activePlatform: PlatformEntity,
) {
  runtime.status = "gameOver";
  runtime.resultAt = time + GAME_SESSION.gameOverHoldMs;
  runtime.flashTone = "failure";
  runtime.flashUntil = time + PLUM_BLOSSOM_WORLD.failureDuration * 0.45;
  runtime.centerBanner = null;
  runtime.activePlatform = null;
  runtime.resolveUntil = null;
  runtime.disciple.state = "falling";
  runtime.disciple.stateSince = time;
  runtime.disciple.rotation = 0;
  runtime.disciple.fallVelocity = 520;
  runtime.disciple.fallAngularVelocity =
    (activePlatform.velocityX ?? 0) >= 0 ? 200 : -200;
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
  const incomingFromRight = (activePlatform.velocityX ?? 0) < 0;
  const scoreSideOffset = stackedPlatform.width / 2 + 40;
  const scorePopupX = clamp(
    resolvedCenterX + (incomingFromRight ? scoreSideOffset : -scoreSideOffset),
    140,
    PLUM_BLOSSOM_WORLD.width - 140,
  );
  spawnFloatingText(
    runtime,
    scorePopupX,
    stackedPlatform.y + stackedPlatform.height / 2,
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
      1600,
      accuracyTier,
    );
  }
  const milestone = REALM_MILESTONES.find(
    (entry) => entry.floor === runtime.floor,
  );
  if (milestone) {
    runtime.flashTone = "realm";
    runtime.flashUntil = time + PLUM_BLOSSOM_WORLD.perfectFlashDuration * 1.4;
    runtime.centerBanner = {
      id: nextEntityId("banner"),
      title: milestone.title,
      tone: "realm",
      createdAt: time,
      duration: 2400,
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
    runtime.disciple.rotation +=
      runtime.disciple.fallAngularVelocity * deltaSeconds;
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
  if (runtime.flashTone && time >= runtime.flashUntil) {
    runtime.flashTone = null;
  }
}

function stepRuntime(runtime: GameRuntime, time: number, deltaSeconds: number) {
  if (runtime.status === "ready") {
    if (time >= runtime.readyEndsAt) {
      runtime.status = "playing";
      // 절대 시점 anchor — readyEndsAt(perf) 기준으로 GAME_SESSION 길이만큼만 남음.
      // 새로고침 재합류 시 readyEndsAt이 mountAtPerf+0(이미 지난 wall-clock)이라
      // sessionEndsAt도 그 시점 + 60s로 고정되어, 남은 wall-clock에 정확히 맞춰 종료.
      // (예전엔 `time + durationMs`로 매번 mount 시점부터 60s 새로 카운팅 → 재합류 시 60s 리셋 버그)
      runtime.sessionEndsAt = runtime.readyEndsAt + GAME_SESSION.durationMs;
      runtime.centerBanner = null;
      spawnActivePlatform(runtime, time);
    }
    updateCamera(runtime, deltaSeconds);
    updateTransientEffects(runtime, time);
    return;
  }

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
  liveRanking,
  gameLoadAt,
  getServerTime,
  renderTickRef,
}: PlumBlossomSlashModuleProps & {
  renderTickRef?: RefObject<(() => void) | null>;
}) {
  // 새로고침 재합류 시 점수 복원용 localStorage 키 — gameLoadAt이 매치 식별자 역할.
  const persistKey = `plum:score:${gameLoadAt}`;

  const [initialBundle] = useState(() => {
    const mountAtPerf = nowMs();
    const readyEndsAtWall = gameLoadAt + READY_SEQUENCE.totalDuration;
    // 새로고침 재합류 시 readyEndsAtWall은 이미 과거 → remainingMs가 음수.
    // Math.max(0,)로 클램프하면 sessionEndsAt이 mount 시점 + 60s가 되어 wall-clock 안 맞음.
    // 음수 그대로 두면 readyEndsAt(perf) < mountAtPerf 가 되어 sessionEndsAt도 wall-clock 정확.
    // BE 시각 기준으로 비교 — FE 시계 skew로 인한 다른 사용자 대비 어긋남 방지.
    const wallNow = getServerTime ? getServerTime() : Date.now();
    const remainingMs = readyEndsAtWall - wallNow;
    const runtime = createInitialRuntime(
      playerName,
      mountAtPerf,
      mountAtPerf + remainingMs,
    );
    // 이미 ready phase가 끝난 상태로 mount(재합류) → 첫 snapshot에서도 sessionEndsAt이 잡혀
    // 60초 깜빡임 없이 정확한 남은시간 표시. stepRuntime 첫 호출과 동일한 작업을 미리 수행.
    // status도 playing으로 — ready 상태로 표시되면 ready overlay가 잠시 보이는 race 발생.
    if (remainingMs <= 0) {
      runtime.status = "playing";
      runtime.sessionEndsAt = runtime.readyEndsAt + GAME_SESSION.durationMs;
      // 재합류 — 첫 platform 즉시 spawn해서 disciple이 슬래시 가능하도록.
      // (정상 흐름의 stepRuntime ready→playing 전이와 동등.)
      spawnActivePlatform(runtime, mountAtPerf);
    }
    // 새로고침 재합류 — 기존 매치 점수/floor 복원
    try {
      const saved = localStorage.getItem(persistKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, unknown>;
        // 구버전 호환: 숫자 하나(score)만 저장돼있던 경우
        if (typeof parsed === "number") {
          runtime.score = parsed;
          runtime.bestScore = Math.max(runtime.bestScore, parsed);
        } else if (parsed && typeof parsed === "object") {
          const score = typeof parsed.score === "number" ? parsed.score : 0;
          const floor = typeof parsed.floor === "number" ? parsed.floor : 0;
          const bestScore =
            typeof parsed.bestScore === "number" ? parsed.bestScore : score;
          const bestFloor =
            typeof parsed.bestFloor === "number" ? parsed.bestFloor : floor;
          if (score > 0) {
            runtime.score = score;
            runtime.bestScore = Math.max(runtime.bestScore, bestScore);
          }
          if (floor > 0) {
            runtime.floor = floor;
            runtime.bestFloor = Math.max(runtime.bestFloor, bestFloor);
          }
        }
      }
    } catch {
      // 구버전 plain number 호환 — JSON 파싱 실패 시 parseInt 시도.
      try {
        const saved = localStorage.getItem(persistKey);
        if (saved) {
          const n = parseInt(saved, 10);
          if (!isNaN(n) && n > 0) {
            runtime.score = n;
            runtime.bestScore = Math.max(runtime.bestScore, n);
          }
        }
      } catch {
        /* silent */
      }
    }
    return {
      runtime,
      snapshot: makeSnapshot(runtime, mountAtPerf),
      activeMotion: getActivePlatformMotionState(runtime),
      discipleMotion: getDiscipleMotionState(runtime),
    };
  });

  const runtimeRef = useRef<GameRuntime>(initialBundle.runtime);
  const activePlatformMotionRef = useRef<ActivePlatformMotionState | null>(
    initialBundle.activeMotion,
  );
  const discipleMotionRef = useRef<DiscipleMotionState>(
    initialBundle.discipleMotion,
  );
  const [snapshot, setSnapshot] = useState<PlumBlossomSlashSnapshot>(
    initialBundle.snapshot,
  );

  // 점수/floor 변경 시 localStorage 보존. 결과 phase 도달하면 cleanup.
  useEffect(() => {
    if (snapshot.status === "result") {
      try {
        localStorage.removeItem(persistKey);
      } catch {
        /* silent */
      }
      return;
    }
    if (snapshot.score > 0 || snapshot.floor > 0) {
      try {
        localStorage.setItem(
          persistKey,
          JSON.stringify({
            score: snapshot.score,
            floor: snapshot.floor,
            bestScore: snapshot.bestScore,
            bestFloor: snapshot.bestFloor,
          }),
        );
      } catch {
        /* silent */
      }
    }
  }, [
    snapshot.score,
    snapshot.floor,
    snapshot.bestScore,
    snapshot.bestFloor,
    snapshot.status,
    persistKey,
  ]);
  const finishNotifiedRef = useRef(false);
  const slashAudioRef = useRef<HTMLAudioElement | null>(null);
  const upgradeAudioRef = useRef<HTMLAudioElement | null>(null);
  const bgmAudioRef = useRef<HTMLAudioElement | null>(null);
  const perfectAudioRef = useRef<HTMLAudioElement | null>(null);
  const failAudioRef = useRef<HTMLAudioElement | null>(null);

  const refreshSnapshot = useCallback((time: number) => {
    activePlatformMotionRef.current = getActivePlatformMotionState(
      runtimeRef.current,
    );
    discipleMotionRef.current = getDiscipleMotionState(runtimeRef.current);
    setSnapshot(makeSnapshot(runtimeRef.current, time));
  }, []);

  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  const notifyFinish = useCallback((result: PlumBlossomSlashResult) => {
    onFinishRef.current?.(result);
  }, []);

  const handleSlash = useCallback(() => {
    const runtime = runtimeRef.current;
    if (
      runtime.status !== "playing" ||
      !runtime.activePlatform ||
      runtime.activePlatform.state === "resolving" ||
      runtime.resolveUntil
    ) {
      return;
    }

    const slashAudio = slashAudioRef.current;
    if (slashAudio) {
      try {
        slashAudio.currentTime = 0;
        void slashAudio.play().catch(() => {});
      } catch {
        // ignore audio failures
      }
    }

    resolveSlash(runtime, nowMs());
    refreshSnapshot(nowMs());
  }, [refreshSnapshot]);

  // 백그라운드 탭 → 복귀 시 직전 프레임 시각을 reset해서 dt 폭탄 방지.
  // stepRuntime 자체는 wall-clock(performance.now()) 기반(time >= sessionEndsAt)으로
  // 종료 판정이 자동 catch-up되므로 추가 처리 불필요.
  const previousFrameTimeRef = useRef<number | null>(null);
  const handleVisibilityResume = useCallback(() => {
    previousFrameTimeRef.current = nowMs();
    refreshSnapshot(nowMs());
  }, [refreshSnapshot]);
  useVisibilitySync(handleVisibilityResume);

  useEffect(() => {
    let animationFrame = 0;
    previousFrameTimeRef.current = nowMs();
    let lastSnapshotAt = 0;
    const SNAPSHOT_INTERVAL = 1000 / 30;
    // 백그라운드에서 raf 정지 → 복귀 시 큰 dt를 고정 step(16ms)으로 fast-forward해서 wall-clock에 catch-up.
    // 안 하면 다른 플레이어 대비 혼자 늦어짐. 상한 90s — 가장 긴 게임 길이 + 여유.
    const FAST_FORWARD_GAP_MS = 100;
    const FAST_FORWARD_STEP_MS = 16;
    const FAST_FORWARD_MAX_MS = 90_000;

    const frame = (time: number) => {
      const runtime = runtimeRef.current;
      const previousTime = previousFrameTimeRef.current ?? time;
      const rawDtMs = time - previousTime;
      previousFrameTimeRef.current = time;

      if (rawDtMs > FAST_FORWARD_GAP_MS) {
        // 백그라운드 복귀 — fast-forward
        let remaining = Math.min(rawDtMs, FAST_FORWARD_MAX_MS);
        let virtualTime = previousTime;
        while (remaining > 0) {
          const stepMs = Math.min(FAST_FORWARD_STEP_MS, remaining);
          virtualTime += stepMs;
          stepRuntime(runtime, virtualTime, stepMs / 1000);
          remaining -= stepMs;
        }
      } else {
        const deltaSeconds = Math.min(rawDtMs / 1000, 1 / 24);
        stepRuntime(runtime, time, deltaSeconds);
      }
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
  }, [refreshSnapshot, renderTickRef]);

  useEffect(() => {
    // BE가 result 단계에서 일부 플레이어만 담은 RANKING_UPDATE를 보내는 경우가 있어
    // 단순 교체하면 보드가 6→2명으로 축소되는 버그 발생. 닉네임 기준 merge로
    // 마지막 풀 ranking을 보존하면서 새 데이터 갱신, 점수 기준 1224 재랭킹.
    runtimeRef.current.liveRanking = mergeLiveRanking(
      runtimeRef.current.liveRanking,
      liveRanking ?? null,
    );
    updateRankingState(runtimeRef.current);
    refreshSnapshot(nowMs());
  }, [liveRanking, refreshSnapshot]);

  useEffect(() => {
    if (
      snapshot.status === "result" &&
      snapshot.result &&
      !finishNotifiedRef.current
    ) {
      finishNotifiedRef.current = true;
      notifyFinish(snapshot.result);
      // 매치 종료 — localStorage 점수 정리
      try {
        localStorage.removeItem(persistKey);
      } catch {
        /* silent */
      }
    }
  }, [notifyFinish, snapshot.result, snapshot.status, persistKey]);

  useEffect(() => {
    const slashAudio = new Audio(PLUM_BLOSSOM_SOUNDS.slash);
    slashAudio.preload = "auto";
    slashAudioRef.current = slashAudio;

    const upgradeAudio = new Audio(PLUM_BLOSSOM_SOUNDS.upgrade);
    upgradeAudio.preload = "auto";
    upgradeAudioRef.current = upgradeAudio;

    const perfectAudio = new Audio(PLUM_BLOSSOM_SOUNDS.perfect);
    perfectAudio.preload = "auto";
    perfectAudioRef.current = perfectAudio;

    const failAudio = new Audio(PLUM_BLOSSOM_SOUNDS.fail);
    failAudio.preload = "auto";
    failAudioRef.current = failAudio;

    const bgmAudio = new Audio(PLUM_BLOSSOM_SOUNDS.bgm);
    bgmAudio.preload = "auto";
    bgmAudio.loop = true;
    bgmAudio.volume = 0.5;
    bgmAudioRef.current = bgmAudio;

    return () => {
      bgmAudio.pause();
      bgmAudio.currentTime = 0;
      slashAudioRef.current = null;
      upgradeAudioRef.current = null;
      perfectAudioRef.current = null;
      failAudioRef.current = null;
      bgmAudioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const bgm = bgmAudioRef.current;
    if (!bgm) {
      return;
    }
    if (snapshot.status === "result") {
      bgm.pause();
      bgm.currentTime = 0;
      return;
    }
    if (!bgm.paused) {
      return;
    }

    const tryPlay = () => {
      void bgm.play().catch((err: unknown) => {
        const e = err as { name?: string; message?: string };
        console.warn(
          `[PLUM bgm] play failed: ${e?.name ?? "?"}: ${e?.message ?? ""}`,
        );
        const retry = () => {
          void bgm.play().catch(() => {});
        };
        bgm.addEventListener("canplaythrough", retry, { once: true });
      });
    };

    if (bgm.readyState >= 3) {
      tryPlay();
    } else {
      bgm.addEventListener("canplaythrough", tryPlay, { once: true });
      return () => bgm.removeEventListener("canplaythrough", tryPlay);
    }
  }, [snapshot.status]);

  useEffect(() => {
    if (snapshot.flashTone === "realm") {
      const upgradeAudio = upgradeAudioRef.current;
      if (upgradeAudio) {
        try {
          upgradeAudio.currentTime = 0;
          void upgradeAudio.play().catch(() => {});
        } catch {
          // ignore
        }
      }
    } else if (snapshot.flashTone === "perfect") {
      const perfectAudio = perfectAudioRef.current;
      if (perfectAudio) {
        try {
          perfectAudio.currentTime = 0;
          void perfectAudio.play().catch(() => {});
        } catch {
          // ignore
        }
      }
    } else if (snapshot.flashTone === "failure") {
      const failAudio = failAudioRef.current;
      if (failAudio) {
        try {
          failAudio.currentTime = 0;
          void failAudio.play().catch(() => {});
        } catch {
          // ignore
        }
      }
    }
  }, [snapshot.flashTone]);

  return {
    snapshot,
    handleSlash,
    activePlatformMotionRef,
    discipleMotionRef,
  };
}
