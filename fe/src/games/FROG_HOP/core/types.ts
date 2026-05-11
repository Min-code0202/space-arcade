// ─────────────────────────────────────────────────────────────────────────────
// FROG_HOP 도메인 타입 (점프 + 자동 스크롤 모델 — Crossy Road 스타일).
// 캐릭터: 한 칸씩 점프 (정수 col/row). 화면이 자동 위로 스크롤.
// 화면 밖(카메라 뒤) 떨어지면 죽음. 발판/물/악어는 기존과 동일.
// ─────────────────────────────────────────────────────────────────────────────

export type RowKind = "SAFE" | "LOTUS" | "CROC" | "MIXED";

export type FlowDir = -1 | 1;

// stone: 못 지나가는 장애물 (착지 X)
// lotusDark: 진한 초록 — 영구 발판 (fade X)
// lotusLight: 기본색(연한 초록) — 착지하면 3초 후 가라앉는 발판 (fade O)
export type TileKind = "stone" | "lotusDark" | "lotusLight";

export interface Tile {
  kind: TileKind;
  baseCol: number;
}

export interface Crocodile {
  col: number;
  dir: FlowDir;
  speed: number;
  lastUpdateMs: number;
  // 마지막 dir 반전 시각 — 쿨다운 안에는 다시 반전 안 함 (좁은 곳 끼임 무한 반전 방지).
  lastBounceMs: number;
  // 색 변형용 hash (0..1) — drawCrocodile에서 hue/saturate/brightness shift.
  tint: number;
}

export interface Row {
  index: number;
  kind: RowKind;
  flowDir: FlowDir;
  flowSpeed: number;
  createdAt: number;
  tiles: Tile[];
  crocs: Crocodile[];
  flies: Fly[];
}

// 발판 위 착지 상태 — 한 칸 점프 도착 후 그 발판 위에 머무름.
export interface LandedTile {
  rowIdx: number;
  tileBaseCol: number;
  kind: TileKind;
  landedAtMs: number;
}

// 점프 애니메이션 — 한 칸 이동을 JUMP_DURATION_MS 동안 보간.
export interface JumpAnim {
  fromCol: number;
  fromRow: number;
  toCol: number;
  toRow: number;
  startMs: number;
  durationMs: number;
}

export type JumpDir = "FWD" | "BACK" | "LEFT" | "RIGHT";

// 화면에 떠다니는 텍스트 — +10 점수, 근접! 알림, 황금! 보너스 등.
export interface FloatingText {
  kind: "score" | "nearMiss" | "golden";
  col: number;
  row: number;
  startMs: number; // 등장 시각. 미래 시각이면 그 시각까지 안 보임.
  value?: number; // score용
}

// 황금파리 — lotus 위에 놓이는 보너스. 먹으면 5초 동안 무적+속도 2배.
export interface Fly {
  col: number;
  eaten: boolean;
}

export interface DeathFx {
  col: number;
  row: number;
  startMs: number;
  // 죽음 사유 — fall(화면 밖), water, croc.
  reason: "fall" | "water" | "croc";
}

export interface GameState {
  startedAtPerf: number | null;

  // 캐릭터 정수 격자 위치. 점프 중엔 jump 객체로 보간.
  col: number;
  row: number;

  // 카메라 — 자동 위로 스크롤. 캐릭터가 카메라 위로 너무 가면 따라감 (lerp).
  // cameraRow가 캐릭터 row보다 N 이상 위에 있으면 캐릭터가 화면 밖 → 죽음.
  cameraRow: number;
  cameraCol: number;

  // 점프
  jump: JumpAnim | null;
  facingDir: 1 | -1;

  // 입력 디바운스
  lastInputAt: number;

  // 발판 추적 (lotus fade timer 용)
  landed: LandedTile | null;
  depletedLotuses: Set<string>;
  fadingLotuses: Map<string, number>;

  // 사망/부활
  dead: boolean;
  deathAt: number | null;
  respawnAt: number | null;
  deathFx: DeathFx | null;

  // 점수 — 도달 row × 10
  score: number;
  bestScore: number;
  highestRow: number;

  // 줄 streaming
  rows: Map<number, Row>;
  furthestRow: number;

  // 시각
  shakeUntil: number;
  bodyVisibleRatio: number; // sprite 클리핑 (수영/늪 위 = 작게, 발판 = 크게)
  splashFx: { col: number; row: number; startMs: number } | null;
  floatingTexts: FloatingText[];
  // 황금파리 먹으면 이 timestamp까지 무적 + 속도 2배. 0이면 비활성.
  goldenUntil: number;
  // 마지막 fly가 spawn된 row. 이 row와 새 row 거리가 MIN_FLY_ROW_GAP 이상일 때만 새 fly 허용.
  // 무적 중에도 새 fly 안 나옴 (이 값을 future로 밀어버려 차단).
  lastFlySpawnRow: number;
  // 매치 seed — fly spawn 결정에 사용해 모든 player가 같은 row에서 동일하게 fly 등장.
  seed: number;
}

export type GamePhase = "info" | "ready" | "play" | "result";
