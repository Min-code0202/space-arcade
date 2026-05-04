import type { GameState, NpcLines, NpcSpeaker, RoundConfig } from "../types";

type UpdateEngineParams = {
  state: GameState;
  dt: number;
  now: number;
  rounds: RoundConfig[];
  npcLines: NpcLines;
  canvasW: number;
  canvasH: number;
  tsunamiPrepMs: number;
  tsunamiDurationMs: number;
  round2EventLockAfterTsunamiMs: number;
  random: (min: number, max: number) => number;
  pickOne: (arr: string[]) => string;
  isRound2: (roundIdx: number) => boolean;
  setHint: (text: string) => void;
  npcSay: (side: NpcSpeaker, line: string) => void;
  npcSayMaybe: (side: NpcSpeaker, line: string, gapMs?: number) => void;
  endGame: (success: boolean, reason?: string) => void;
  applyRound2Modifiers: (now: number) => void;
  separateOverlapping: () => void;
  syncHud: () => void;
};

const applyChaoticShuffle = (
  state: GameState,
  config: RoundConfig,
  now: number,
  params: Pick<
    UpdateEngineParams,
    | "canvasW"
    | "canvasH"
    | "random"
    | "tsunamiDurationMs"
    | "round2EventLockAfterTsunamiMs"
    | "setHint"
    | "npcSay"
    | "pickOne"
    | "npcLines"
  >
): void => {
  const active = state.bubbles.filter((bubble) => !bubble.isPopped);
  for (const bubble of active) {
    bubble.x = Math.max(40, Math.min(params.canvasW - 40, bubble.x + params.random(-230, 230)));
    bubble.y = Math.max(40, Math.min(params.canvasH - 70, bubble.y + params.random(-170, 170)));
    const angle = params.random(0, Math.PI * 2);
    const burst =
      !bubble.isDecoy && bubble.speedMultiplier > 1
        ? params.random(config.speed * 0.5, config.speed)
        : params.random(config.speed * 2.0, config.speed * 3.4);
    bubble.vx = Math.cos(angle) * burst;
    bubble.vy = Math.sin(angle) * burst;
  }

  state.shakeUntil = now + 700;
  state.tsunamiUntil = now + params.tsunamiDurationMs;
  state.hazardLockUntil = now + params.round2EventLockAfterTsunamiMs;
  state.round2NextModifierAt = Math.max(state.round2NextModifierAt, state.hazardLockUntil + 300);
  params.setHint("");
  params.npcSay("left", params.pickOne(params.npcLines.tsunamiAfter));
};

export const updateGameEngineTick = (params: UpdateEngineParams): void => {
  const {
    state,
    dt,
    now,
    rounds,
    npcLines,
    canvasW,
    canvasH,
    tsunamiPrepMs,
    tsunamiDurationMs,
    round2EventLockAfterTsunamiMs,
    random,
    pickOne,
    isRound2,
    setHint,
    npcSay,
    npcSayMaybe,
    endGame,
    applyRound2Modifiers,
    separateOverlapping,
    syncHud
  } = params;

  state.floatingScores = state.floatingScores.filter((popup) => now - popup.createdAt < popup.ttl);
  state.comboPopups = state.comboPopups.filter((popup) => now - popup.createdAt < popup.ttl);
  state.missPopups = state.missPopups.filter((popup) => now - popup.createdAt < popup.ttl);
  state.missSmokes = state.missSmokes.filter((smoke) => now - smoke.createdAt < smoke.ttl);
  if (!state.running) return;

  state.remainMs -= dt;
  if (state.remainMs <= 0) {
    state.remainMs = 0;
    // 모든 방울 다 누른 상태에서 timer 만료 → success로 전환 (라운드 클리어).
    // 그렇지 않으면 시간 소진 fail.
    if (state.cleared) {
      endGame(true);
    } else {
      endGame(false, "시간이 모두 소진됐어요.");
    }
    return;
  }

  const config = rounds[state.roundIdx];
  const shouldStartTsunami =
    state.tsunamiPendingUntil === 0 &&
    now >= state.hazardLockUntil &&
    config.shuffleEverySec > 0 &&
    now - state.roundStartMs - state.lastShuffleAt >= config.shuffleEverySec * 1000;

  if (shouldStartTsunami) {
    state.lastShuffleAt = now - state.roundStartMs;
    state.tsunamiPendingUntil = now + tsunamiPrepMs;
    state.shakeUntil = now + 240;
    setHint("해일 경고! 곧 배치가 크게 흔들려요.");
    npcSay("left", pickOne(npcLines.tsunamiWarning));
  }

  if (state.tsunamiPendingUntil > 0 && now >= state.tsunamiPendingUntil) {
    state.tsunamiPendingUntil = 0;
    state.tsunamiPopupUntil = now + 1100;
    state.tsunamiPopupText = "WAVE!";
    setHint("");
    applyChaoticShuffle(state, config, now, {
      canvasW,
      canvasH,
      random,
      tsunamiDurationMs,
      round2EventLockAfterTsunamiMs,
      setHint,
      npcSay,
      pickOne,
      npcLines
    });
  }

  if (isRound2(state.roundIdx) && now >= state.round2NextModifierAt && now >= state.hazardLockUntil) {
    applyRound2Modifiers(now);
    npcSayMaybe("right", pickOne(npcLines.round2Pressure), 1800);
  }

  for (const bubble of state.bubbles) {
    if (bubble.isPopped) continue;

    const t = now * 0.001 + bubble.wobbleSeed;
    const tsunamiActive = now < state.tsunamiUntil;
    const tsunamiFactor = tsunamiActive ? (state.tsunamiUntil - now) / tsunamiDurationMs : 0;
    const sideWave = tsunamiActive ? Math.sin(now * 0.044 + bubble.y * 0.045) * 26 * tsunamiFactor : 0;
    const verticalWave = tsunamiActive ? Math.cos(now * 0.038 + bubble.x * 0.035) * 16 * tsunamiFactor : 0;

    const effectiveSpeed = bubble.speedMultiplier;
    bubble.x += bubble.vx * effectiveSpeed * dt * 0.001 + sideWave * dt * 0.015;
    bubble.y += bubble.vy * effectiveSpeed * dt * 0.001 + Math.sin(t) * config.wobble + verticalWave * dt * 0.01;

    if (bubble.x - bubble.r < 18) {
      bubble.x = 18 + bubble.r;
      bubble.vx *= -1;
    }
    if (bubble.x + bubble.r > canvasW - 18) {
      bubble.x = canvasW - 18 - bubble.r;
      bubble.vx *= -1;
    }
    if (bubble.y - bubble.r < 20) {
      bubble.y = 20 + bubble.r;
      bubble.vy *= -1;
    }
    if (bubble.y + bubble.r > canvasH - 36) {
      bubble.y = canvasH - 36 - bubble.r;
      bubble.vy *= -1;
    }
  }

  separateOverlapping();

  if (state.remainMs <= 10000 && state.remainMs > 0) {
    npcSayMaybe("left", pickOne(npcLines.tension), 4200);
  }

  const tsunamiScrollFactor = now < state.tsunamiUntil ? 2 : 1;
  state.bgScroll += dt * 0.006 * tsunamiScrollFactor;
  state.fgScroll += dt * 0.02 * tsunamiScrollFactor;
  syncHud();
};
