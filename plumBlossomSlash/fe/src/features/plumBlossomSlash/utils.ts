import {
  DEFAULT_RANKING_SEED,
  DIFFICULTY_TIERS,
  PLUM_BLOSSOM_WORLD,
  READY_SEQUENCE,
  REALM_THRESHOLDS,
  SCORE_RULES,
  STAGE_LINES,
} from "./config";
import type {
  AccuracyTier,
  RankingParticipant,
  RealmName,
  ReadyDisplay,
} from "./types";

let entityId = 0;

export function nextEntityId(prefix: string) {
  entityId += 1;
  return `${prefix}-${entityId}`;
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function lerp(current: number, target: number, amount: number) {
  return current + (target - current) * amount;
}

export function getDifficultyForFloor(floor: number) {
  return (
    DIFFICULTY_TIERS.find(
      (tier) => floor >= tier.minFloor && floor <= tier.maxFloor,
    ) ?? DIFFICULTY_TIERS[DIFFICULTY_TIERS.length - 1]
  );
}

export function getMovementSpeed(floor: number) {
  const tier = getDifficultyForFloor(floor);
  if (!Number.isFinite(tier.maxFloor)) {
    return tier.speedMax;
  }

  const progress = clamp(
    (floor - tier.minFloor) / Math.max(tier.maxFloor - tier.minFloor, 1),
    0,
    1,
  );
  return lerp(tier.speedMin, tier.speedMax, progress);
}

export function getSpawnDelay(floor: number) {
  return getDifficultyForFloor(floor).spawnDelay;
}

export function getAccuracyTier(ratio: number): AccuracyTier {
  if (ratio >= SCORE_RULES.manrihyangThreshold) {
    return "manrihyang";
  }
  if (ratio >= SCORE_RULES.bunbunThreshold) {
    return "bunbun";
  }
  if (ratio >= SCORE_RULES.jeomjeomThreshold) {
    return "jeomjeom";
  }
  if (ratio >= SCORE_RULES.mangaeThreshold) {
    return "mangae";
  }
  if (ratio >= SCORE_RULES.rakrakThreshold) {
    return "rakrak";
  }
  if (ratio > 0) {
    return "normal";
  }
  return "miss";
}

export function getAccuracyBonus(tier: AccuracyTier) {
  return SCORE_RULES.bonuses[tier];
}

export function getAccuracyLabel(tier: AccuracyTier) {
  return SCORE_RULES.labels[tier];
}

export function getCurrentRealm(floor: number): RealmName {
  return REALM_THRESHOLDS.reduce((realm, entry) => {
    if (floor >= entry.minFloor) {
      return entry.realm;
    }
    return realm;
  }, REALM_THRESHOLDS[0].realm);
}

export function getReadyDisplay(remainingMs: number): ReadyDisplay {
  if (remainingMs <= 1000) {
    return { subtitle: READY_SEQUENCE.subtitle, countdownText: "시작!" };
  }

  return {
    subtitle: READY_SEQUENCE.subtitle,
    countdownText: String(Math.ceil(remainingMs / 1000) - 1),
  };
}

export function getStatusLine(floor: number) {
  return STAGE_LINES[floor % STAGE_LINES.length];
}

export function getCurrentRank(
  seed: RankingParticipant[] | undefined,
  score: number,
  floor: number,
  lastSuccessAt: number,
  playerName: string,
) {
  const board = buildRankingBoard(
    seed,
    score,
    floor,
    lastSuccessAt,
    playerName,
  );
  return board.find((entry) => entry.isCurrentPlayer)?.rank ?? 0;
}

export function buildRankingBoard(
  seed: RankingParticipant[] | undefined,
  score: number,
  floor: number,
  lastSuccessAt: number,
  playerName: string,
) {
  const merged = [
    ...(seed ?? DEFAULT_RANKING_SEED),
    {
      nickname: playerName,
      score,
      floor,
      lastSuccessAt,
      isCurrentPlayer: true,
    },
  ];

  const fullySorted = merged
    .sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      if (b.floor !== a.floor) {
        return b.floor - a.floor;
      }
      return b.lastSuccessAt - a.lastSuccessAt;
    })
    .map((entry, index) => ({
      ...entry,
      rank: index + 1,
    }));

  const topFive = fullySorted.slice(0, 5);
  const currentPlayer = fullySorted.find((entry) => entry.isCurrentPlayer);

  if (currentPlayer && currentPlayer.rank > 5) {
    return [...topFive, currentPlayer];
  }

  return topFive;
}

export function getPlatformBounds(
  width: number,
  centerX: number = PLUM_BLOSSOM_WORLD.width / 2,
) {
  const baseWidth = PLUM_BLOSSOM_WORLD.basePlatformWidth;
  const baseHalfWidth = baseWidth / 2;
  const worldMinX = PLUM_BLOSSOM_WORLD.activeSpawnInset + baseHalfWidth;
  const worldMaxX =
    PLUM_BLOSSOM_WORLD.width -
    PLUM_BLOSSOM_WORLD.activeSpawnInset -
    baseHalfWidth;
  const fullSpan = worldMaxX - worldMinX;

  const widthRatio = Math.max(0.5, Math.min(1, width / baseWidth));
  const scaledSpan = fullSpan * widthRatio;

  let minX = centerX - scaledSpan / 2;
  let maxX = centerX + scaledSpan / 2;

  if (minX < worldMinX) {
    const shift = worldMinX - minX;
    minX += shift;
    maxX += shift;
  }
  if (maxX > worldMaxX) {
    const shift = maxX - worldMaxX;
    minX -= shift;
    maxX -= shift;
  }

  return { minX, maxX };
}
