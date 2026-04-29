import { SeededRandom } from './SeededRandom.js';
import { DIFF, CANVAS, ASSET, JUMP } from './constants.js';

const PW = ASSET.BLOCK.W;           // 56
const SW = ASSET.SPIKE.W;           // 56
// 페이즈별 리듬 간격 (s) — 낮을수록 장애물 밀도 높음
const MIN_T_DEFAULT = 0.44;
const MIN_T_EXTREME = 0.32;           // 피드백 #1: 0.30 → 0.32 — EXTREME 리듬 살짝 완화
const EXTREME_SPEED_MULT = 1.40;     // 피드백 #1: 1.55 → 1.40 — 490 × 1.40 = 686 px/s
const GATE_BUFFER_MS = 1800;         // 피드백 #4: 1500 → 1800 — 게이트 전후 숨돌릴 공간
// 피드백 #8: FLIGHT 억까 완화 — very_narrow 115→128
const PIPE_GAPS = { pipe_wide: 220, pipe: 180, pipe_narrow: 140, pipe_very_narrow: 128 };

// BLOCKY 직후 강제 휴지 — 페이즈별 분리 필수 (FLIP에 floor spike 배치 버그 방지)
const POST_BLOCKY_NORMAL = ['coin', 'spike_1', 'spike_2'];
const POST_BLOCKY_FLIP   = ['coin', 'spike_ceil_1', 'spike_ceil_2'];

// 인접 시 억까 콤보 방지 (필요 시 확장)
const FORBIDDEN_ADJACENT = {};

// 복합 클러스터 — 연속 금지
const COMPLEX = new Set([
  'block', 'stair_set', 'block_spike', 'spike_block_spike',
  'spike_1', 'spike_2',
  'swinging_axe', 'moving_platform', 'spike_ceil_combo',
  'fireball_low', 'fireball_high', 'fireball_wall', 'lava_pit', 'lava_fireball',
  'fireball_ceil', 'spike_ceil_3', 'fireball_spike_ceil',
  'block_ceil', 'block_spike_ceil', 'stair_set_flip', 'astral_orb',
  'triple_spike', 'fireball_rhythm',
]);

// block/무거운 장애물 — 전후 safe gap 필요
const BLOCKY = new Set([
  'block', 'stair_set', 'block_spike', 'spike_block_spike', 'lava_pit', 'lava_fireball',
  'stair_set_flip',
]);

// ── 공개 API ──────────────────────────────────────────

export function generateMap(seed) {
  const rng     = new SeededRandom(seed);
  const flavor  = rollFlavors(rng);
  const phases  = generatePhases(rng, flavor);
  const objects = [];

  let worldX            = 600;
  let simTime           = 0;
  let nextPhaseIdx      = 1;
  let currentPhase      = phases[0].name;
  let lastPipeGapCenter = null;
  let lastPipeDelta     = 0;
  let lastType          = null;

  while (simTime < DIFF.DURATION - 2000) {
    while (nextPhaseIdx < phases.length && simTime >= phases[nextPhaseIdx].start) {
      const nextPhaseName = phases[nextPhaseIdx].name;
      objects.push(buildGate(worldX + 30, nextPhaseName));
      const bufSpeed = getSpeed(simTime / DIFF.DURATION, currentPhase);
      worldX  += bufSpeed * (GATE_BUFFER_MS / 1000) + 16;
      simTime += GATE_BUFFER_MS;
      currentPhase      = nextPhaseName;
      lastPipeGapCenter = null;
      lastPipeDelta     = 0;
      lastType          = null;
      nextPhaseIdx++;
    }

    const t     = simTime / DIFF.DURATION;
    const speed = getSpeed(t, currentPhase, flavor);
    const ips   = getIPS(t);
    const type  = pickType(rng, currentPhase, lastType, t, flavor);

    const { builtObjects, width, needsExtraGap } = buildObject(type, worldX, rng, {
      lastPipeGapCenter, lastPipeDelta, phase: currentPhase, simTime,
    });
    objects.push(...builtObjects);

    let gap;
    if (currentPhase === 'FLIGHT') {
      // 피드백 #8: FLIGHT 파이프 간 최소 여유 확대 — 85 → 110
      gap = Math.max(speed / ips - 24, 110);
    } else {
      const minT = currentPhase === 'EXTREME' ? MIN_T_EXTREME : MIN_T_DEFAULT;
      gap = Math.max(Math.floor(speed * minT) - width, DIFF.GAP_MIN);
      // safeGap — EXTREME은 AIR_TIME 그대로(1.0×): 착지 후 즉시 재점프 가능 수준의 최소값
      // 마진 = (safeGap 시간) - AIR_TIME ≥ 0. 1.0이면 margin = 0 → 즉시 재점프 필수 (극한)
      // 1.05이면 margin = 0.026s (5% 여유). EXTREME은 "즉시 재점프 허용"이 핵심
      const safeGapMult = currentPhase === 'EXTREME' ? 1.02 : 1.4;
      const safeGap = Math.floor(speed * JUMP.AIR_TIME * safeGapMult);
      if (BLOCKY.has(type) || BLOCKY.has(lastType)) gap = Math.max(gap, safeGap);
      if (needsExtraGap) {
        // EXTREME needsExtraGap: AIR_TIME × 0.95 — 허용 마진 없음, 정확한 타이밍 필수
        // 수학 검증: negative 마진이면 unfair → 0.95로 하한 유지
        const extraMult = currentPhase === 'EXTREME' ? 0.98 : 1.2;
        gap = Math.max(gap, Math.floor(safeGap * extraMult));
      }
    }

    if (type.startsWith('pipe') && builtObjects.length > 0) {
      const newCenter = builtObjects[0].y + builtObjects[0].h + (PIPE_GAPS[type] ?? 180) / 2;
      lastPipeDelta     = lastPipeGapCenter != null ? newCenter - lastPipeGapCenter : 0;
      lastPipeGapCenter = newCenter;
    } else {
      lastPipeGapCenter = null;
      lastPipeDelta     = 0;
    }

    lastType = type;
    const advance = width + gap;
    worldX  += advance;
    simTime += (advance / speed) * 1000;
  }

  objects.push({
    type: 'finish', worldX: worldX + 100,
    w: ASSET.FINISH.W, h: ASSET.FINISH.H,
    hitW: ASSET.FINISH.HIT_W, hitH: ASSET.FINISH.HIT_H,
    y: CANVAS.CEIL_Y, isPassed: false,
  });

  return { objects, phases, specialties: flavor.specialties };
}

export function generatePhases(rng, flavor = null) {
  const phases      = [];
  const modes       = ['NORMAL', 'FLIGHT', 'FLIP'];
  // 시드마다 EXTREME 길이 가변 (8-14s) — 런마다 서스펜스 길이 다름
  const EXTREME_DUR   = flavor?.extremeDurationMs ?? 12000;
  const EXTREME_START = 60000 - EXTREME_DUR;

  let time = 0;
  // 시드가 첫 페이즈도 결정 (NORMAL 편향 유지하되 FLIGHT/FLIP 시작도 가능)
  const firstPhase = flavor?.firstPhase ?? 'NORMAL';
  const firstEnd   = rng.nextInt(5000, 8000);
  phases.push({ name: firstPhase, start: 0, end: firstEnd });
  let prevMode = firstPhase;
  time = firstEnd;

  while (time < EXTREME_START - 2000) {
    const dur        = rng.nextInt(5000, 8000);
    const available  = modes.filter(m => m !== prevMode);
    // flightBias/flipBias 로 선택 편향 적용
    const weights    = available.map(m => {
      if (m === 'FLIGHT') return flavor?.flightBias ?? 1;
      if (m === 'FLIP')   return flavor?.flipBias   ?? 1;
      return 1;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let pick = rng.next() * total;
    let mode = available[0];
    for (let i = 0; i < available.length; i++) {
      pick -= weights[i];
      if (pick <= 0) { mode = available[i]; break; }
    }
    const end = Math.min(time + dur, EXTREME_START);
    phases.push({ name: mode, start: time, end });
    prevMode = mode;
    time     = end;
  }

  if (time < EXTREME_START) {
    phases.push({ name: 'NORMAL', start: time, end: EXTREME_START });
  }
  phases.push({ name: 'EXTREME', start: EXTREME_START, end: 60000 });
  return phases;
}

export function getPhaseFromArray(phases, elapsedMs) {
  return phases.find(p => elapsedMs >= p.start && elapsedMs < p.end)?.name
    ?? phases[phases.length - 1].name;
}

// 피드백 #11: 초반에 급격히 올라가고 이후 고정되는 역-커브 해소
// ramp 을 t 자체로 — 60초 내내 점진적 상승. easeInOutCubic 으로 중반 흐름 매끄럽게.
function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function getSpeed(t, phase = 'NORMAL', flavor = null) {
  const ramp = Math.min(1, Math.max(0, t));
  const base = DIFF.SPEED_MIN + (DIFF.SPEED_MAX - DIFF.SPEED_MIN) * easeInOutCubic(ramp);
  const extremeMul = flavor?.extremeSpeedMul ?? EXTREME_SPEED_MULT;
  return phase === 'EXTREME' ? base * extremeMul : base;
}

export function getIPS(t) {
  const ramp = Math.min(1, Math.max(0, t));
  return DIFF.IPS_MIN + (DIFF.IPS_MAX - DIFF.IPS_MIN) * easeInOutCubic(ramp);
}

// ── 내부 헬퍼 ─────────────────────────────────────────

// 시드별 flavor — 같은 시드만 동일, 다른 시드는 확연히 다른 런
// 핵심: 넓은 배율 (0.3-2.2) + 각 페이즈에 "특기" obstacle 1-2개 추가 3-5배 강조
function rollFlavors(rng) {
  const w = (min = 0.45, max = 2.0) => rng.nextRange(min, max);   // 넓은 기본 배율

  // 각 페이즈의 "특기" obstacle 선택 — 시드마다 그 페이즈 성격 결정
  const pickSpecialty = (items) => items[rng.nextInt(0, items.length)];
  const normalSpec   = pickSpecialty(['stair_set', 'swinging_axe', 'moving_platform', 'block_spike', 'spike_2']);
  const flightSpec   = pickSpecialty(['pipe_narrow', 'pipe_very_narrow', 'astral_orb', 'pipe_wide']);
  const flipSpec     = pickSpecialty(['spike_ceil_combo', 'fireball_spike_ceil', 'block_ceil', 'stair_set_flip', 'fireball_ceil']);
  const extremeSpec  = pickSpecialty(['fireball_wall', 'fireball_rhythm', 'triple_spike', 'lava_fireball', 'spike_block_spike', 'lava_pit']);

  const SPECIALTY_BOOST = rng.nextRange(3.0, 5.0);   // 특기는 3-5배 강조

  const phase = (obstacles, spec) => {
    const out = {};
    for (const o of obstacles) out[o] = w();
    out[spec] = (out[spec] ?? 1) * SPECIALTY_BOOST;
    return out;
  };

  return {
    NORMAL: phase(
      ['spike_1', 'spike_2', 'block', 'stair_set', 'swinging_axe', 'moving_platform', 'block_spike', 'coin'],
      normalSpec,
    ),
    FLIGHT: phase(
      ['pipe_wide', 'pipe', 'pipe_narrow', 'pipe_very_narrow', 'astral_orb', 'coin'],
      flightSpec,
    ),
    FLIP: phase(
      ['spike_ceil_1', 'spike_ceil_2', 'spike_ceil_3', 'spike_ceil_combo',
       'block_ceil', 'block_spike_ceil', 'stair_set_flip',
       'fireball_ceil', 'fireball_spike_ceil', 'coin'],
      flipSpec,
    ),
    EXTREME: phase(
      ['fireball_wall', 'fireball_rhythm', 'triple_spike', 'lava_fireball',
       'spike_block_spike', 'lava_pit', 'block_spike', 'moving_platform'],
      extremeSpec,
    ),

    // EXTREME 속도 ±8% 변주 (이전 ±3% → 더 큰 변동)
    extremeSpeedMul: 1.40 * rng.nextRange(0.92, 1.08),

    // 각 페이즈 특기 obstacle 기록 (디버그/결과창 표시 가능)
    specialties: { NORMAL: normalSpec, FLIGHT: flightSpec, FLIP: flipSpec, EXTREME: extremeSpec },

    // 구조적 변주 (generatePhases 에서 사용)
    extremeDurationMs: rng.nextInt(8000, 14001),   // 8-14초 가변
    firstPhase:        pickSpecialty(['NORMAL', 'NORMAL', 'FLIGHT', 'FLIP']),  // NORMAL 약간 더 빈번
    flightBias:        rng.nextRange(0.7, 1.4),    // 중간 페이즈에서 FLIGHT 얼마나 자주
    flipBias:          rng.nextRange(0.7, 1.4),
  };
}

// 가중치 기반 pick — weights 는 { itemName: multiplier }
function weightedPick(rng, table, weights) {
  if (!weights) return rng.pick(table);
  const expanded = [];
  for (const item of table) {
    const w = weights[item] ?? 1;
    const count = Math.max(1, Math.round(w * 4));   // 4배 단위로 확장
    for (let i = 0; i < count; i++) expanded.push(item);
  }
  return rng.pick(expanded);
}

function pickType(rng, phase, lastType, t, flavor = null) {
  const fw = flavor?.[phase] ?? null;
  if (lastType === null) {
    const easyIntro = {
      NORMAL:  ['coin', 'spike_1'],
      FLIGHT:  ['pipe_wide', 'coin'],
      FLIP:    ['coin', 'spike_ceil_1'],
      EXTREME: ['fireball_low', 'spike_2', 'lava_pit'],  // 첫 장애물부터 압박
    };
    return rng.pick(easyIntro[phase] ?? ['coin']);
  }

  if (BLOCKY.has(lastType)) {
    // FLIP: 천장 기준 장애물만 (floor spike 배치 금지)
    if (phase === 'FLIP')   return rng.pick(POST_BLOCKY_FLIP);
    // NORMAL: 기존 whitelist
    if (phase === 'NORMAL') return rng.pick(POST_BLOCKY_NORMAL);
    // EXTREME: whitelist 제거 — 메인 테이블 사용 (난이도 유지, safeGapMult=1.1이 fireball_wall 착지 충돌 방지)
    // FLIGHT는 BLOCKY 장애물 없음 — 이 블록에 진입 안함
  }

  // 각 페이즈: 전체 table 은 중복 없는 유니크 리스트.
  // t(페이즈 진행도)에 따라 사용 가능 obstacle 범위만 조정 (난이도 ramp).
  // 최종 가중치는 flavor.specialty 가 결정 — 시드마다 다른 obstacle 이 부각됨.

  if (phase === 'NORMAL') {
    const pool = t < 0.25 ? ['spike_1', 'spike_2', 'stair_set', 'block', 'coin']
               : t < 0.55 ? ['spike_2', 'stair_set', 'block', 'swinging_axe', 'moving_platform', 'coin']
               :            ['spike_2', 'stair_set', 'swinging_axe', 'moving_platform', 'block_spike', 'coin'];
    let table = pool;
    if (COMPLEX.has(lastType)) table = table.filter(x => x !== lastType);
    return weightedPick(rng, table, fw);
  }

  if (phase === 'FLIGHT') {
    const pool = t < 0.30 ? ['pipe_wide', 'pipe', 'astral_orb', 'coin']
               : t < 0.60 ? ['pipe_wide', 'pipe', 'pipe_narrow', 'astral_orb', 'coin']
               :            ['pipe', 'pipe_narrow', 'pipe_very_narrow', 'astral_orb'];
    let table = pool;
    if (COMPLEX.has(lastType)) table = table.filter(x => x !== lastType);
    return weightedPick(rng, table, fw);
  }

  if (phase === 'FLIP') {
    const pool = t < 0.35 ? ['spike_ceil_1', 'spike_ceil_2', 'block_ceil', 'stair_set_flip', 'fireball_ceil', 'coin']
               : t < 0.65 ? ['spike_ceil_2', 'spike_ceil_3', 'block_ceil', 'stair_set_flip', 'fireball_ceil', 'fireball_spike_ceil']
               :            ['spike_ceil_3', 'spike_ceil_combo', 'block_ceil', 'block_spike_ceil', 'stair_set_flip', 'fireball_spike_ceil'];
    let table = pool;
    if (COMPLEX.has(lastType)) table = table.filter(x => x !== lastType);
    const forbidden = FORBIDDEN_ADJACENT[lastType];
    if (forbidden) table = table.filter(x => !forbidden.includes(x));
    return weightedPick(rng, table, fw);
  }

  // EXTREME — 전체 풀 단일, 중복 제거. flavor.specialty 가 이번 런 주력 obstacle 결정.
  {
    let table = [
      'fireball_wall', 'fireball_rhythm', 'triple_spike', 'lava_fireball',
      'spike_block_spike', 'lava_pit', 'block_spike', 'moving_platform',
    ];
    if (COMPLEX.has(lastType)) table = table.filter(x => x !== lastType);
    return weightedPick(rng, table, fw);
  }
}

function buildGate(worldX, nextPhase) {
  const h = CANVAS.FLOOR_Y - CANVAS.CEIL_Y;
  return { type: 'gate', worldX, w: 16, h, hitW: 10, hitH: h, y: CANVAS.CEIL_Y, isPassed: false, nextPhase };
}

function spike(worldX, base, countsAsObstacle = true) {
  return { ...base, worldX, type: 'spike', w: ASSET.SPIKE.W, h: ASSET.SPIKE.H, hitW: ASSET.SPIKE.HIT_W, hitH: ASSET.SPIKE.HIT_H, y: CANVAS.FLOOR_Y - ASSET.SPIKE.H, countsAsObstacle };
}
function spikeCeil(worldX, base, countsAsObstacle = true) {
  return { ...base, worldX, type: 'spike_ceil', w: ASSET.SPIKE.W, h: ASSET.SPIKE.H, hitW: ASSET.SPIKE.HIT_W, hitH: ASSET.SPIKE.HIT_H, y: CANVAS.CEIL_Y, countsAsObstacle };
}
function block(worldX, base, countsAsObstacle = true) {
  return { ...base, worldX, type: 'block', w: ASSET.BLOCK.W, h: ASSET.BLOCK.H, hitW: ASSET.BLOCK.HIT_W, hitH: ASSET.BLOCK.HIT_H, y: CANVAS.FLOOR_Y - ASSET.BLOCK.H, countsAsObstacle };
}

function buildObject(type, worldX, rng, opts = {}) {
  const { lastPipeGapCenter = null, lastPipeDelta = 0, phase = 'NORMAL' } = opts;
  const base = { worldX, isPassed: false };

  switch (type) {

    case 'spike_1':
      return { builtObjects: [spike(worldX, base)], width: SW };

    case 'spike_2':
      return {
        builtObjects: [spike(worldX, base, true), spike(worldX + SW, base, false)],
        width: SW * 2,
      };

    case 'spike_ceil_1':
      return { builtObjects: [spikeCeil(worldX, base)], width: SW };

    case 'spike_ceil_2':
      return {
        builtObjects: [spikeCeil(worldX, base, true), spikeCeil(worldX + SW, base, false)],
        width: SW * 2,
      };

    case 'block':
      return { builtObjects: [block(worldX, base, true)], width: ASSET.BLOCK.W };

    // stair_set — 3단 계단 (1H→2H→3H), 각 너비=2블럭(112px), 정상 후 spike
    case 'stair_set': {
      const BW = ASSET.BLOCK.W;   // 56
      const BH = ASSET.BLOCK.H;   // 44
      const TREAD = BW * 2;       // 112 (반응시간 ~0.24s @460px/s)
      return {
        builtObjects: [
          // 1단: 1블럭 높이 (y=436)
          { ...base, worldX: worldX,           type: 'block', w: TREAD, h: BH,   hitW: TREAD-2, hitH: BH,   y: CANVAS.FLOOR_Y - BH,   countsAsObstacle: true  },
          // 2단: 2블럭 높이 (y=392)
          { ...base, worldX: worldX + TREAD,   type: 'block', w: TREAD, h: BH*2, hitW: TREAD-2, hitH: BH*2, y: CANVAS.FLOOR_Y - BH*2, countsAsObstacle: false },
          // 3단: 3블럭 높이 (y=348)
          { ...base, worldX: worldX + TREAD*2, type: 'block', w: TREAD, h: BH*3, hitW: TREAD-2, hitH: BH*3, y: CANVAS.FLOOR_Y - BH*3, countsAsObstacle: false },
          // 정상 직후 spike — 착지 후 다음 점프 강요
          spike(worldX + TREAD*3 + 20, base, false),
        ],
        width: TREAD * 3 + 20 + SW,
        needsExtraGap: true,
      };
    }

    case 'block_spike': {
      const GAP_MID = 20;
      return {
        builtObjects: [
          block(worldX, base, true),
          spike(worldX + ASSET.BLOCK.W + GAP_MID, base, false),
        ],
        width: ASSET.BLOCK.W + GAP_MID + SW,
        needsExtraGap: true,
      };
    }

    case 'spike_block_spike': {
      const GAP_MID = 20;
      return {
        builtObjects: [
          spike(worldX, base, true),
          block(worldX + SW + GAP_MID, base, false),
          spike(worldX + SW + GAP_MID + ASSET.BLOCK.W + GAP_MID, base, false),
        ],
        width: SW + GAP_MID + ASSET.BLOCK.W + GAP_MID + SW,
        needsExtraGap: true,
      };
    }

    // ── 신규 장애물 ─────────────────────────────────────

    // fireball_low: 점프 없이 서있으면 맞음. 점프하면 통과 (낮은 공중)
    case 'fireball_low': {
      const FB = ASSET.FIREBALL;
      return {
        builtObjects: [{
          ...base, type: 'fireball',
          w: FB.W, h: FB.H, hitW: FB.HIT_W, hitH: FB.HIT_H,
          y: CANVAS.FLOOR_Y - 72, countsAsObstacle: true,
        }],
        width: FB.W,
      };
    }

    // fireball_high: 점프 최고점 근처. 점프 타이밍 조절 필요 (저점프면 통과)
    case 'fireball_high': {
      const FB = ASSET.FIREBALL;
      return {
        builtObjects: [{
          ...base, type: 'fireball',
          w: FB.W, h: FB.H, hitW: FB.HIT_W, hitH: FB.HIT_H,
          y: CANVAS.FLOOR_Y - 130, countsAsObstacle: true,
        }],
        width: FB.W,
      };
    }

    // fireball_wall: 2연속 저공 파이어볼 — 서있으면 hit, 점프하면 통과 (더 넓은 체공 요구)
    // 물리 검증: y=408 → hitbox 414~442. 지상(427~471) hit ✓. 정점(350~394): 394 < 414 → 통과 ✓
    case 'fireball_wall': {
      const FB = ASSET.FIREBALL;
      const GAPW = 20;
      return {
        builtObjects: [
          { ...base, worldX: worldX,           type: 'fireball', w: FB.W, h: FB.H, hitW: FB.HIT_W, hitH: FB.HIT_H, y: CANVAS.FLOOR_Y - 72, countsAsObstacle: true },
          { ...base, worldX: worldX + FB.W + GAPW, type: 'fireball', w: FB.W, h: FB.H, hitW: FB.HIT_W, hitH: FB.HIT_H, y: CANVAS.FLOOR_Y - 72, countsAsObstacle: false },
        ],
        width: FB.W * 2 + GAPW,
      };
    }

    // lava_fireball: 진입부 저공 파이어볼 → 함정 — 파이어볼 보고 점프하면 함정까지 한번에 클리어
    // 물리 검증: fireball y=412 → hitbox 418~446. 지상(427~471) hit ✓. 정점(350~394): 394 < 418 → 통과 ✓
    case 'lava_fireball': {
      const FB = ASSET.FIREBALL;
      const LW = rng.nextInt(110, 155);
      return {
        builtObjects: [
          { ...base, worldX: worldX, type: 'fireball',
            w: FB.W, h: FB.H, hitW: FB.HIT_W, hitH: FB.HIT_H,
            y: CANVAS.FLOOR_Y - 68, countsAsObstacle: true },
          { ...base, worldX: worldX + FB.W + 14, type: 'lava_pit',
            w: LW, h: CANVAS.H - CANVAS.FLOOR_Y, hitW: LW, hitH: 40,
            y: CANVAS.FLOOR_Y, countsAsObstacle: false },
        ],
        width: FB.W + 14 + LW,
        needsExtraGap: true,
      };
    }

    // lava_pit (Inferno) — 바닥 구멍. isGrounded 플레이어가 x 범위 지나가면 피격.
    case 'lava_pit': {
      const LW = rng.nextInt(110, 170);   // 너비 110~170. 점프 수평도달 228~(EXTREME 308) 이내 확실 통과
      return {
        builtObjects: [{
          ...base, type: 'lava_pit',
          w: LW, h: CANVAS.H - CANVAS.FLOOR_Y,
          hitW: LW, hitH: 40,
          y: CANVAS.FLOOR_Y,
          countsAsObstacle: true,
        }],
        width: LW,
        needsExtraGap: true,
      };
    }

    // swinging_axe (Arcane) — 천장 매달린 진자 도끼, 수평 진동
    case 'swinging_axe': {
      const A = ASSET.SWINGING_AXE;
      return {
        builtObjects: [{
          ...base, type: 'swinging_axe',
          w: A.W, h: A.H, hitW: A.HIT_W, hitH: A.HIT_H,
          centerX: worldX + A.W / 2,
          amplitude: A.AMP,
          period: A.PERIOD,
          phase: rng.next() * Math.PI * 2,
          chainH: A.CHAIN_H,
          y: CANVAS.CEIL_Y + A.CHAIN_H,     // 정지 y (동적 갱신은 GameEngine에서 x만 변경)
          countsAsObstacle: true,
        }],
        width: A.W + A.AMP * 2,              // 진폭 고려해 여유 확보
      };
    }

    // moving_platform — 단방향 공중 발판 클러스터
    // 경로 A (지상): 진입 spike 뛰기 → 발판 아래 통과 → 퇴출 spike_2 뛰기
    // 경로 B (발판): 진입 spike 뛰며 발판 착지 → 높은 위치에서 퇴출 spike_2 여유 클리어
    case 'moving_platform': {
      const P = ASSET.MOVING_PLATFORM;
      return {
        builtObjects: [
          spike(worldX, base, true),
          { ...base, worldX: worldX + SW + 16, type: 'moving_platform',
            w: P.W, h: P.H, hitW: P.HIT_W, hitH: P.HIT_H,
            y: P.Y,
            baseY: P.Y, ampY: P.AMP_Y, period: P.PERIOD,
            phase: rng.next() * Math.PI * 2,
            countsAsObstacle: false },
          spike(worldX + SW + 16 + P.W + 20,      base, false),
          spike(worldX + SW + 16 + P.W + 20 + SW, base, false),
        ],
        width: SW + 16 + P.W + 20 + SW * 2,
        needsExtraGap: true,
      };
    }

    // fireball_ceil — FLIP 전용 천장 파이어볼
    // 물리 검증(새 JUMP_FLIP=880): 천장(y=60, hitbox 63~99) → fireball hitbox(86~114) → 충돌 ✓
    // FLIP 정점(y=181, hitbox 184~220) → fireball bottom=114 → NO COLLISION ✓
    case 'fireball_ceil': {
      const FB = ASSET.FIREBALL;
      return {
        builtObjects: [{
          ...base, type: 'fireball',
          w: FB.W, h: FB.H, hitW: FB.HIT_W, hitH: FB.HIT_H,
          y: CANVAS.CEIL_Y + 20, countsAsObstacle: true,
        }],
        width: FB.W,
      };
    }

    // spike_ceil_3 — FLIP 전용 3연속 천장 스파이크 (더 넓은 체공 필요)
    case 'spike_ceil_3':
      return {
        builtObjects: [
          spikeCeil(worldX,          base, true),
          spikeCeil(worldX + SW,     base, false),
          spikeCeil(worldX + SW * 2, base, false),
        ],
        width: SW * 3,
      };

    // fireball_spike_ceil — FLIP 천장 파이어볼 + 스파이크 콤보 (한 번의 점프 DOWN 으로 통과)
    // fireball y=80 (hitbox 86~114): 천장 플레이어(63~99) HIT — 점프 강제
    // spike_ceil y=60 (hitbox 69~107): 천장 플레이어 HIT — 동일 safe window 공유
    // 단일 FLIP 점프 safe window [0.049, 0.477]s ≈ 231px @540px/s: FB.W+gap+SW=130px 내 통과 ✓
    case 'fireball_spike_ceil': {
      const FB = ASSET.FIREBALL;
      return {
        builtObjects: [
          { ...base, worldX: worldX, type: 'fireball',
            w: FB.W, h: FB.H, hitW: FB.HIT_W, hitH: FB.HIT_H,
            y: CANVAS.CEIL_Y + 20, countsAsObstacle: true },
          spikeCeil(worldX + FB.W + 34, base, false),
        ],
        width: FB.W + 34 + SW,
      };
    }

    // astral_orb — FLIGHT 전용 마법 에너지 장벽 (Inferno fireball ≠, Astral 테마)
    // 랜덤 높이 — 비행 경로 차단, 상하로 회피
    case 'astral_orb': {
      const SZ = 34;
      const fy = rng.nextInt(CANVAS.CEIL_Y + 55, CANVAS.FLOOR_Y - 90);
      return {
        builtObjects: [{
          ...base, type: 'astral_orb',
          w: SZ, h: SZ, hitW: 26, hitH: 26,
          y: fy, countsAsObstacle: true,
        }],
        width: SZ,
      };
    }

    // block_ceil — FLIP 전용 천장 블록 (NORMAL block의 뒤집힌 버전)
    // 천장(y=60)에 달린 블록. 천장 플레이어(hitbox 63~99) vs block(60~104): HIT → 점프 필수
    // FLIP 정점(y=181, hitbox 184~220) vs block bottom=104: 184>104 → 통과 ✓
    case 'block_ceil':
      return {
        builtObjects: [{
          ...base, type: 'block',
          w: ASSET.BLOCK.W, h: ASSET.BLOCK.H,
          hitW: ASSET.BLOCK.HIT_W, hitH: ASSET.BLOCK.HIT_H,
          y: CANVAS.CEIL_Y, countsAsObstacle: true,
        }],
        width: ASSET.BLOCK.W,
      };

    // block_spike_ceil — FLIP 전용 천장 블록+스파이크 (NORMAL block_spike의 뒤집힌 버전)
    // 한 번의 점프로 두 장애물 모두 통과 가능
    case 'block_spike_ceil': {
      const GAP = 20;
      return {
        builtObjects: [
          { ...base, worldX: worldX, type: 'block',
            w: ASSET.BLOCK.W, h: ASSET.BLOCK.H,
            hitW: ASSET.BLOCK.HIT_W, hitH: ASSET.BLOCK.HIT_H,
            y: CANVAS.CEIL_Y, countsAsObstacle: true },
          spikeCeil(worldX + ASSET.BLOCK.W + GAP, base, false),
        ],
        width: ASSET.BLOCK.W + GAP + SW,
        needsExtraGap: true,
      };
    }

    // stair_set_flip — FLIP 전용 계단형 천장 블록 3개 (NORMAL stair_set의 뒤집힌 버전)
    // 물리 분석: FLIP MAX_H=121px (peak y=181, hitbox top=184)
    // - h=88 block 진입은 가능하나, 블록 종료 시점 descent로 exit에서 overlap → 불가능 (검증됨)
    // - 동일 h=44 블록 3개 + 적절한 gap = 2회 점프로 클리어 가능 (앞 2개는 jump 1, 3번째는 jump 2)
    // 클리어 윈도우: y>101 during [0.049, 0.477]s since jump. block 통과 시간 0.112s
    case 'stair_set_flip': {
      const BW = ASSET.BLOCK.W;  // 56
      const BH = ASSET.BLOCK.H;  // 44
      const GAP = 100;           // 각 블록 사이 간격
      return {
        builtObjects: [
          // 블록 1 (점프 1회차로 클리어)
          { ...base, worldX: worldX, type: 'block',
            w: BW, h: BH, hitW: BW-2, hitH: BH,
            y: CANVAS.CEIL_Y, countsAsObstacle: true },
          // 블록 2 (점프 1회차 중 peak 근처에서 클리어)
          { ...base, worldX: worldX + BW + GAP, type: 'block',
            w: BW, h: BH, hitW: BW-2, hitH: BH,
            y: CANVAS.CEIL_Y, countsAsObstacle: false },
          // 블록 3 (착지 후 2회차 점프 필요)
          { ...base, worldX: worldX + 2 * (BW + GAP), type: 'block',
            w: BW, h: BH, hitW: BW-2, hitH: BH,
            y: CANVAS.CEIL_Y, countsAsObstacle: false },
        ],
        width: 3 * BW + 2 * GAP,  // 168 + 200 = 368
        needsExtraGap: true,
      };
    }

    // triple_spike — EXTREME 3연속 spike
    // @837px/s: GAP 430, 전체 cluster 간격 (SW+GAP=486)/837 = 0.581s
    // AIR_TIME 0.526 → 재점프 마진 0.055s (수학적으로 fair, 극도 타이트)
    case 'triple_spike': {
      const GAP = 430;
      return {
        builtObjects: [
          spike(worldX,                               base, true),
          spike(worldX + SW + GAP,                    base, false),
          spike(worldX + SW + GAP + SW + GAP,         base, false),
        ],
        width: SW * 3 + GAP * 2,
        needsExtraGap: true,
      };
    }

    // fireball_rhythm — EXTREME 3연속 fireball_low
    // @837px/s: (FB+GAP=480)/837 = 0.574s → margin 0.048s. 빡빡한 리듬 점프
    case 'fireball_rhythm': {
      const FB = ASSET.FIREBALL;
      const GAP = 440;
      return {
        builtObjects: [
          { ...base, worldX: worldX,                   type: 'fireball',
            w: FB.W, h: FB.H, hitW: FB.HIT_W, hitH: FB.HIT_H,
            y: CANVAS.FLOOR_Y - 72, countsAsObstacle: true },
          { ...base, worldX: worldX + FB.W + GAP,      type: 'fireball',
            w: FB.W, h: FB.H, hitW: FB.HIT_W, hitH: FB.HIT_H,
            y: CANVAS.FLOOR_Y - 72, countsAsObstacle: false },
          { ...base, worldX: worldX + FB.W*2 + GAP*2,  type: 'fireball',
            w: FB.W, h: FB.H, hitW: FB.HIT_W, hitH: FB.HIT_H,
            y: CANVAS.FLOOR_Y - 72, countsAsObstacle: false },
        ],
        width: FB.W * 3 + GAP * 2,
        needsExtraGap: true,
      };
    }

    // spike_ceil_combo — FLIP 전용 2파 천장 스파이크 리듬
    // Wave1: spike_ceil x1 (56px) → Gap 240px (플레이어 재부착 시간 확보) → Wave2: spike_ceil x2
    case 'spike_ceil_combo': {
      const GAP = 240;
      return {
        builtObjects: [
          spikeCeil(worldX, base, true),
          { ...base, worldX: worldX + SW + Math.floor(GAP / 2) - ASSET.COIN.W / 2,
            type: 'coin', w: ASSET.COIN.W, h: ASSET.COIN.H,
            hitW: ASSET.COIN.HIT_W, hitH: ASSET.COIN.HIT_H,
            y: CANVAS.CEIL_Y + 52, countsAsObstacle: false },
          spikeCeil(worldX + SW + GAP,      base, false),
          spikeCeil(worldX + SW + GAP + SW, base, false),
        ],
        width: SW + GAP + SW * 2,
        needsExtraGap: false,
      };
    }

    // ── 파이프 4종 (FLIGHT) ───────────────────────────────
    case 'pipe':
    case 'pipe_wide':
    case 'pipe_narrow':
    case 'pipe_very_narrow': {
      const gapH   = PIPE_GAPS[type] ?? 180;
      const minTop = CANVAS.CEIL_Y + 50;
      const maxTop = CANVAS.FLOOR_Y - gapH - 50;
      const fullRange = maxTop - minTop;
      const shift     = Math.floor(fullRange * 0.65);

      let gapTop;
      if (lastPipeGapCenter != null) {
        const prevTop     = lastPipeGapCenter - gapH / 2;
        const continueDir = lastPipeDelta !== 0 && rng.nextInt(0, 10) < 7;
        if (continueDir) {
          const dir = lastPipeDelta > 0 ? 1 : -1;
          const lo  = dir > 0 ? Math.min(maxTop, prevTop + 20) : Math.max(minTop, prevTop - shift);
          const hi  = dir > 0 ? Math.min(maxTop, prevTop + shift) : Math.max(minTop, prevTop - 20);
          gapTop = lo <= hi ? rng.nextInt(lo, hi + 1) : rng.nextInt(minTop, maxTop + 1);
        } else {
          const lo = Math.max(minTop, prevTop - shift);
          const hi = Math.min(maxTop, prevTop + shift);
          gapTop = rng.nextInt(lo, hi + 1);
        }
      } else {
        gapTop = rng.nextInt(minTop, maxTop + 1);
      }

      const topH    = gapTop - CANVAS.CEIL_Y;
      const bottomY = gapTop + gapH;
      const botH    = CANVAS.FLOOR_Y - bottomY;
      const pw      = ASSET.PIPE.W;
      return {
        builtObjects: [
          { ...base, type: 'pipe_top',    w: pw, h: topH, hitW: pw-4, hitH: topH, y: CANVAS.CEIL_Y, variant: type, countsAsObstacle: true  },
          { ...base, type: 'pipe_bottom', w: pw, h: botH, hitW: pw-4, hitH: botH, y: bottomY,       variant: type, countsAsObstacle: false },
        ],
        width: pw,
      };
    }

    case 'coin': {
      const coinY = phase === 'FLIP'   ? CANVAS.CEIL_Y + 52
                  : phase === 'FLIGHT' ? Math.floor(CANVAS.CEIL_Y + (CANVAS.FLOOR_Y - CANVAS.CEIL_Y - ASSET.COIN.H) / 2)
                  : CANVAS.FLOOR_Y - 80;
      const o = { ...base, type, w: ASSET.COIN.W, h: ASSET.COIN.H, hitW: ASSET.COIN.HIT_W, hitH: ASSET.COIN.HIT_H, y: coinY };
      return { builtObjects: [o], width: o.w };
    }

    default:
      return { builtObjects: [spike(worldX, base)], width: SW };
  }
}
