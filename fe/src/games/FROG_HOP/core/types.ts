// ─────────────────────────────────────────────────────────────────────────────
// FROG_HOP 도메인 타입 (수영 모델).
// 캐릭터는 수영(자동 row 전진) + 좌/우 hold로 col 부드러운 이동.
// 발판(돌/연꽃) 위에선 정지·휴식. 돌 무제한, 연꽃 5초 fade-out.
// 악어는 발판과 충돌하면 dir 반전.
// ─────────────────────────────────────────────────────────────────────────────

export type RowKind = "SAFE" | "LOTUS" | "CROC" | "MIXED";

export type FlowDir = -1 | 1;

export type TileKind = "stone" | "lotus" | "lotusSmall";

export interface Tile {
  kind: TileKind;
  baseCol: number; // 흐름 시작 col (lotus는 흐르고, stone은 고정)
}

// 악어 — 매 프레임 mutate. 발판과 만나면 dir 반전.
export interface Crocodile {
  col: number; // 현재 col (소수)
  dir: FlowDir;
  speed: number; // col/ms (절대값)
  lastUpdateMs: number;
}

export interface Row {
  index: number;
  kind: RowKind;
  flowDir: FlowDir;
  flowSpeed: number; // lotus 흐름 속도 (col/ms)
  createdAt: number;
  tiles: Tile[];
  crocs: Crocodile[];
}

// 발판 위 착지 상태.
export interface LandedTile {
  rowIdx: number;
  tileBaseCol: number; // 어떤 tile에 착지했는지 식별 (lotus의 baseCol)
  kind: TileKind;
  landedAtMs: number; // 착지 시각 (perfNow 기준)
}

export interface DeathFx {
  col: number;
  row: number;
  startMs: number;
}

// 매 프레임 mutate되는 게임 상태.
export interface GameState {
  // 시간
  startedAtPerf: number | null;

  // 위치 (둘 다 소수)
  col: number; // 0..COLS-1
  row: number; // 0.. (소수, 수영 중엔 부드럽게 증가)
  // 카메라가 추적하는 col — state.col을 천천히 lerp로 따라간다. lotus drift처럼 빠른
  // col 변화는 한 박자 늦게 따라가서 사용자가 lotus 흐름 시각 cue를 볼 수 있다.
  cameraCol: number;

  // 입력 hold 상태 (좌우와 동일하게 ↑도 hold 모델).
  upHeld: boolean; // ↑ hold — row 부드럽게 증가
  downHeld: boolean; // ↓ hold — row 부드럽게 감소
  leftHeld: boolean;
  rightHeld: boolean;

  // 현재 캐릭터 위치의 발판 추적 (lotus fade timer 위해).
  // 매 프레임 derived로 갱신 — 캐릭터가 같은 lotus에 머물면 timer 유지.
  landed: LandedTile | null;

  // depleted lotus 추적 — fade 끝난 lotus는 더 이상 안전 발판이 아님 (영영 disable).
  // key = `${rowIdx}:${baseCol}`.
  depletedLotuses: Set<string>;
  // 한 번 fade 시작된 lotus는 캐릭터가 떠나도 시간 진행. key → fade 시작 시각.
  // 캐릭터가 다시 와도 처음부터 5초 X — 진행 중인 fade 그대로 이어진다.
  fadingLotuses: Map<string, number>;
  // depleted 직후 자동 착지 차단 시각 — 옆 lotus가 흘러 들어와 다시 자동 착지되는 것 방지.
  // 사용자가 새 keydown 입력하면 즉시 unblock.
  autoLandBlockedUntil: number;
  // sprite 클리핑(수영 ↔ 발판 위) 부드러운 transition 위한 lerp ratio.
  // 0 = 얼굴만(수영), 1 = 전신(발판). 매 frame target 향해 lerp.
  bodyVisibleRatio: number;
  // 발판 착지 splash 효과 — 자동 착지 시점에 한 번 트리거. canvasRenderer에서 0.5초간 그림.
  splashFx: { col: number; row: number; startMs: number } | null;

  // 시각
  facingDir: 1 | -1; // 마지막 좌/우 — frog sprite flip
  swimFrameMs: number; // sprite 시퀀스 위상 — 항상 누적 (시간 기반).
  lastInputAt: number; // 마지막 hold 입력 감지 시각 — 이후 BURST_MS 동안 sprite 시퀀스 강제 재생.

  // 죽음/부활
  dead: boolean;
  deathAt: number | null;
  respawnAt: number | null;
  deathFx: DeathFx | null;

  // 점수 — 최고 도달 row × 10
  score: number;
  bestScore: number;
  highestRow: number; // 도달한 최고 row (정수, ≥0)

  // 줄 streaming
  rows: Map<number, Row>;
  furthestRow: number;

  // 흔들림
  shakeUntil: number;

  // 입력 디바운스 (↑ 토글)
  lastSwimToggleAt: number;
}

export type GamePhase = "info" | "ready" | "play" | "result";
