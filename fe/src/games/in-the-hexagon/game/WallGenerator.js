import { SeededRandom } from './SeededRandom.js';
import {
  PHASE, PHASE_TIMELINE, WALL, PHASE_WARNING_MS,
  SWING, HIPHOP_SYNCOPATION, ROCK_THRASH, EDM_DROP,
} from './constants.js';

// ── 시드 기반 벽 맵 pre-generation ─────────────────
// 각 벽: {
//   spawnTime: ms
//   phase:     'JAZZ' | 'CLASSICAL' | 'HIPHOP' | 'ROCK' | 'EDM'
//   n:         변의 수 (Infinity 원형)
//   rotation:  벽 자체 회전 (rad)
//   gaps:      [{ centerAngle, width, decorative? }]
//   radius:    runtime shrink
//   closingGap/pulsing/swing: 페이즈 기믹 플래그
//   consumed:  통과 판정
// }
//
// selectedBgms?: { JAZZ:{bpm,...}, CLASSICAL:{...}, ... } — 시드 기반으로 미리 고른 BGM
//   주어지면 페이즈별 wall spawn 간격 = 60/bpm * cfg.beatsPerWall (음악 동기화)
//   미주어지면 cfg.wallInterval 기존 정적값 사용 (BGM 미로드 fallback)
export function generateWallMap(seed, selectedBgms = null) {
  const rng = new SeededRandom(seed);

  // ── 시드별 flavor — 같은 시드만 동일. 다른 시드는 기믹 강도/guest 확률 ±30% 변주 ──
  const flavor = rollFlavors(rng);

  const walls = [];

  for (let pi = 0; pi < PHASE_TIMELINE.length; pi++) {
    const phase = PHASE_TIMELINE[pi];
    const cfg = PHASE[phase.name];
    // BGM 선택 시점에 BPM 받아 effective interval로 덮어쓰기. 같은 시드는 같은 결과 유지.
    const bpm = selectedBgms?.[phase.name]?.bpm;
    const wallInterval = bpm
      ? (60 / bpm) * (cfg.beatsPerWall ?? 1.5)
      : cfg.wallInterval;
    const pf  = flavor[phase.name];
    // D2: 모든 페이즈 시작 시 1s 유예 — 전환 웨이브가 이 윈도우를 채움
    let t = phase.start + 1000;

    // 피드백: 마지막 페이즈도 다른 페이즈와 동일한 여유만 — 끝까지 벽 나옴
    //         이전엔 -2000ms 로 silence 만들어서 "게임 멈춤" 혼란 유발
    const wallLifetimeMs = (WALL.SPAWN_R - WALL.DESPAWN_R) / cfg.wallSpeed * 1000;
    const cutoff = phase.end - wallLifetimeMs - 200;

    const dropZoneAt = phase.name === 'EDM'
      ? phase.start + (phase.end - phase.start) * EDM_DROP.AT_FRAC
      : null;
    let dropTriggered = false;

    let phaseWallCount = 0;
    const phaseDur = phase.end - phase.start;
    while (t < cutoff) {
      const progress = (t - phase.start) / phaseDur;
      const tempoMul = progress < 0.30 ? 1.08
                     : progress < 0.75 ? 0.94
                     : 1.03;

      // EDM drop zone — silence + burst
      if (phase.name === 'EDM' && !dropTriggered && t >= dropZoneAt) {
        t += EDM_DROP.SILENCE_MS;
        for (let k = 0; k < EDM_DROP.BURST_N && t < cutoff; k++) {
          walls.push(makeWall(rng, phase.name, cfg, t, phaseWallCount, pf));
          t += EDM_DROP.BURST_MS;
          phaseWallCount += 1;
        }
        dropTriggered = true;
        continue;
      }

      // EDM spiral triplet — 시드에 따라 5~14%
      if (phase.name === 'EDM' && rng.next() < pf.spiralChance) {
        const { next, used } = makeSpiralTriplet(rng, cfg, t, wallInterval);
        walls.push(...next);
        t += used * tempoMul;
        phaseWallCount += 3;
        continue;
      }

      // Rock thrash — 시드에 따라 4~15% + Hiphop 게스트 (낮은 확률)
      const thrashRoll = rng.next();
      const thrashCh = phase.name === 'ROCK'   ? pf.thrashChance
                     : phase.name === 'HIPHOP' ? pf.hiphopThrashGuest
                     : 0;
      if (thrashCh > 0 && phaseWallCount > 0 && thrashRoll < thrashCh) {
        walls.push(makeWall(rng, phase.name, cfg, t, phaseWallCount, pf));
        t += ROCK_THRASH.THRASH_MS;
        walls.push(makeWall(rng, phase.name, cfg, t, phaseWallCount + 1, pf));
        t += wallInterval * 1000 * ROCK_THRASH.POST_MUL * tempoMul;
        phaseWallCount += 2;
        continue;
      }

      walls.push(makeWall(rng, phase.name, cfg, t, phaseWallCount, pf));

      if (phase.name === 'HIPHOP') {
        const mul = HIPHOP_SYNCOPATION[phaseWallCount % HIPHOP_SYNCOPATION.length];
        t += wallInterval * 1000 * mul * tempoMul;
      } else {
        t += wallInterval * 1000 * tempoMul;
      }
      phaseWallCount += 1;
    }
  }
  return walls;
}

// ── Flavor roll — 시드 기반 기믹 확률/게스트 표 ───────
// 각 시드가 4인 조에게 다른 체감을 주도록 모든 확률 파라미터를 ±30% 지터
function rollFlavors(rng) {
  return {
    JAZZ: {
      swingChance:      rng.nextRange(SWING.CHANCE * 0.7, SWING.CHANCE * 1.3),
      swingAmpScale:    rng.nextRange(0.8, 1.2),
      closingChance:    0,
      // guest: 4각형에 대칭 페어 (반대쪽 slice) — 낮은 확률
      symmetricGuest:   rng.next() < 0.40 ? rng.nextRange(0.04, 0.10) : 0,
      pulsingMain:      false,
      pulsingProb:      0,
      pulsingGuest:     0,
      decorativeChance: 0,
      spiralChance:     0,
      thrashChance:     0,
      hiphopThrashGuest:0,
      symmetricChance:  0,
    },
    CLASSICAL: {
      swingChance:      rng.next() < 0.5 ? rng.nextRange(0.10, 0.22) : 0,  // guest swing
      swingAmpScale:    rng.nextRange(0.6, 1.0),
      symmetricChance:  rng.nextRange(0.25, 0.50),
      closingChance:    rng.next() < 0.3 ? rng.nextRange(0.05, 0.12) : 0,  // guest closing
      pulsingMain:      false,
      pulsingProb:      0,
      pulsingGuest:     0,
      decorativeChance: 0,
      spiralChance:     0,
      thrashChance:     0,
      hiphopThrashGuest:0,
      symmetricGuest:   0,
    },
    HIPHOP: {
      swingChance:      0,
      swingAmpScale:    1,
      symmetricChance:  0,
      decorativeChance: rng.nextRange(0.03, 0.12),
      closingChance:    rng.next() < 0.3 ? rng.nextRange(0.06, 0.14) : 0,  // guest closing
      pulsingMain:      false,
      pulsingProb:      0,
      pulsingGuest:     0,
      hiphopThrashGuest:rng.next() < 0.45 ? rng.nextRange(0.04, 0.10) : 0,  // guest thrash
      spiralChance:     0,
      thrashChance:     0,
      symmetricGuest:   0,
    },
    ROCK: {
      swingChance:      0,
      swingAmpScale:    1,
      symmetricChance:  0,
      decorativeChance: 0,
      closingChance:    rng.nextRange(0.10, 0.22),
      pulsingMain:      false,                                        // "꾸물꾸물" 해소 — 전체 pulsing 제거
      pulsingProb:      rng.nextRange(0.35, 0.55),                    // 일부 벽만 pulsing (35~55%)
      pulsingGuest:     0,
      thrashChance:     rng.nextRange(0.05, 0.14),
      hiphopThrashGuest:0,
      symmetricGuest:   rng.next() < 0.40 ? rng.nextRange(0.06, 0.14) : 0,
      spiralChance:     0,
    },
    EDM: {
      swingChance:      0,
      swingAmpScale:    1,
      symmetricChance:  0,
      decorativeChance: 0,
      closingChance:    rng.nextRange(0.22, 0.40),
      pulsingMain:      false,
      pulsingProb:      0,
      pulsingGuest:     0,                                            // EDM pulsing guest 제거 — 꾸물꾸물 해소
      thrashChance:     0,
      hiphopThrashGuest:0,
      symmetricGuest:   0,
      spiralChance:     rng.nextRange(0.05, 0.14),
      multiGapChance:   rng.nextRange(0.05, 0.14),
    },
  };
}

// ── EDM spiral triplet ─────────────────────────────
function makeSpiralTriplet(rng, cfg, t0, wallInterval) {
  const baseRot = rng.nextRange(0, 2 * Math.PI);
  const dir     = rng.next() < 0.5 ? -1 : 1;
  const step    = (Math.PI / 6) * dir;
  const spacing = 220;
  const walls = [];
  for (let k = 0; k < 3; k++) {
    const rot = baseRot + k * step;
    walls.push({
      spawnTime: t0 + k * spacing,
      phase:     'EDM',
      n:         Infinity,
      rotation:  rot,
      gaps:      [{ centerAngle: rot, width: cfg.gapWidth * 1.15 }],
      consumed:  false,
    });
  }
  const used = spacing * 3 + wallInterval * 500;
  return { next: walls, used };
}

function makeWall(rng, phaseName, cfg, spawnTime, phaseWallCount, pf) {
  const isBreather = phaseName === 'JAZZ' && phaseWallCount < 2;

  // closingGap — 시드에 따른 확률 (flavor)
  const closingGap = !isBreather && rng.next() < pf.closingChance;

  // pulsing — Rock 확률적(pulsingProb) + EDM guest(pulsingGuest, 현재 0)
  const pulsing = (pf.pulsingProb > 0 && rng.next() < pf.pulsingProb)
               || (pf.pulsingGuest > 0 && rng.next() < pf.pulsingGuest);

  // swing — Jazz 메인 + Classical 게스트
  let swing = null;
  if (!isBreather && pf.swingChance > 0 && rng.next() < pf.swingChance) {
    swing = {
      amp:   rng.nextRange(SWING.AMP_MIN, SWING.AMP_MAX) * pf.swingAmpScale,
      freq:  rng.nextRange(SWING.FREQ_MIN, SWING.FREQ_MAX),
      phase: rng.nextRange(0, Math.PI * 2),
    };
  }

  const base = {
    spawnTime,
    phase:    phaseName,
    n:        cfg.n,
    closingGap,
    pulsing,
    swing,
    consumed: false,
  };

  if (Number.isFinite(cfg.n)) {
    const sliceAngle = (2 * Math.PI) / cfg.n;
    const gapSlice = rng.nextInt(0, cfg.n);
    const rotation = rng.nextRange(0, 2 * Math.PI);
    const gapCenter = rotation + gapSlice * sliceAngle;
    const gapWidth = isBreather ? (2 * Math.PI / 3) : cfg.gapWidth;
    const gaps = [{ centerAngle: gapCenter, width: gapWidth }];

    // Symmetric pair — Classical 메인 + Jazz/Rock 게스트
    const symCh = pf.symmetricChance + pf.symmetricGuest;
    if (!closingGap && symCh > 0 && rng.next() < symCh) {
      const mirrorSlice = (cfg.n - gapSlice) % cfg.n;
      if (mirrorSlice !== gapSlice) {
        gaps.push({
          centerAngle: rotation + mirrorSlice * sliceAngle,
          width:       cfg.gapWidth,
        });
      }
    }

    // Hiphop decorative fake gap — 시드별 확률
    if (!closingGap && pf.decorativeChance > 0 && rng.next() < pf.decorativeChance) {
      gaps.push({
        centerAngle: gapCenter + Math.PI,
        width:       cfg.gapWidth,
        decorative:  true,
      });
    }
    return { ...base, rotation, gaps };
  }

  // 원형 (EDM) — multiGap 시드별 확률 (pf.multiGapChance)
  const useMultiGap = rng.next() < (pf.multiGapChance ?? 0);
  const rotation = rng.nextRange(0, 2 * Math.PI);

  if (useMultiGap) {
    const gap1 = rotation;
    const gap2 = rotation + rng.nextRange((2 * Math.PI) / 3, (4 * Math.PI) / 3);
    return {
      ...base,
      rotation,
      gaps: [
        { centerAngle: gap1, width: cfg.gapWidth },
        { centerAngle: gap2, width: cfg.gapWidth * 0.9 },
      ],
    };
  }

  return {
    ...base,
    rotation,
    gaps: [{ centerAngle: rotation, width: cfg.gapWidth }],
  };
}

export function getPhaseAt(elapsedMs) {
  for (const p of PHASE_TIMELINE) {
    if (elapsedMs >= p.start && elapsedMs < p.end) return p.name;
  }
  return PHASE_TIMELINE[PHASE_TIMELINE.length - 1].name;
}

export function getUpcomingPhase(elapsedMs, windowMs = PHASE_WARNING_MS) {
  for (let i = 0; i < PHASE_TIMELINE.length - 1; i++) {
    const p = PHASE_TIMELINE[i];
    if (elapsedMs >= p.start && elapsedMs < p.end) {
      const inMs = p.end - elapsedMs;
      if (inMs <= windowMs) return { name: PHASE_TIMELINE[i + 1].name, inMs };
      return null;
    }
  }
  return null;
}

// Seed 일관성 self-test (DEV only)
if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) {
  try {
    const a = JSON.stringify(generateWallMap(0xC0FFEE));
    const b = JSON.stringify(generateWallMap(0xC0FFEE));
    if (a !== b) console.error('[WallGenerator] seed inconsistency — same seed produced different maps');
    else         console.info(`[WallGenerator] seed consistency OK (${a.length} bytes)`);
  } catch (e) {
    console.error('[WallGenerator] seed self-test failed', e);
  }
}
