// ─────────────────────────────────────────────────────────────────────────────
// FROG_HOP 도메인 타입.
// row = 진행 방향(앞), col = 좌우. 출발점 (col=4, row=0).
// ─────────────────────────────────────────────────────────────────────────────

export type RowKind = "SAFE" | "LOTUS" | "CROC" | "MIXED";

export type FlowDir = -1 | 1;

// 발판: stone(고정) / lotus(흐름) / lotusSmall(흐름, 빠름, 보너스 +5).
export type TileKind = "stone" | "lotus" | "lotusSmall";

export interface Tile {
  kind: TileKind;
  // 시간 t=0 기준 베이스 col 위치(소수). 흐름 줄에서는 col 값이 시간에 따라 변한다.
  // 안전 줄(stone)은 baseCol 고정.
  baseCol: number;
}

export interface Crocodile {
  // 시간 t=0 기준 baseCol — 줄의 흐름 dir/speed에 따라 매 frame 갱신.
  baseCol: number;
}

export interface Row {
  index: number; // row 인덱스 (출발점=0). 단조 증가.
  kind: RowKind;
  // 흐름 — SAFE는 0. LOTUS/CROC/MIXED는 ±1.
  flowDir: FlowDir;
  // 흐름 속도 (col/ms) — col 단위로 환산. 0이면 정적.
  flowSpeed: number;
  // 줄 생성 시각 (ms, 게임 시작 0 기준). 매 frame col 위치 = baseCol + flowDir*flowSpeed*(now - createdAt)
  createdAt: number;
  tiles: Tile[];
  crocs: Crocodile[];
  // 작은 연꽃잎(보너스) col — 플레이어가 도착했을 때 +5 1회 부여 후 소진.
  // 도착해서 소진된 col은 set으로 추적해 중복 보너스 방지.
  smallLotusUsed: Set<number>;
}

// 캐릭터 점프 상태.
export interface JumpAnim {
  fromCol: number;
  fromRow: number;
  toCol: number;
  toRow: number;
  startMs: number;
  durationMs: number;
}

export type JumpDir = "FWD" | "BACK" | "LEFT" | "RIGHT";

// 점수 팝업 — 도착 위치 위에서 +N 텍스트가 fade-out.
export interface ScorePopup {
  id: number;
  text: string; // "+10", "+5"
  // 격자 좌표 — 매 프레임 화면 좌표로 변환해서 그림.
  col: number;
  row: number;
  startMs: number;
  duration: number;
  color: string;
}

export interface ComboPopup {
  id: number;
  text: string; // "Combo x5"
  startMs: number;
  duration: number;
  color: string;
}

export interface DeathFx {
  col: number;
  row: number;
  startMs: number;
}

// 매 프레임 mutate되는 게임 상태.
export interface GameState {
  // 시간 — performance.now() 기반, "게임 시작(=play 시작) 시각"을 0으로 본다.
  // null이면 아직 시작 전.
  startedAtPerf: number | null;

  // 현재 캐릭터 격자 위치 (점프 중에는 from/to 보간).
  col: number; // 정수
  row: number;

  // 흐름에 떠밀린 X offset (col 단위, 소수). 한 줄 머무는 동안 떠밀린 값.
  // 점프 도착 시 0으로 리셋되고 lotus 줄에 머무는 동안 누적되어 col에 반영.
  driftCol: number;

  jump: JumpAnim | null;
  lastInputAt: number; // 입력 디바운스
  lastForwardAt: number; // 콤보 idle reset 기준

  // 죽음/부활
  dead: boolean;
  deathAt: number | null; // 사망 시각
  respawnAt: number | null; // 부활할 시각 (deathAt + RESPAWN_DELAY)
  deathFx: DeathFx | null;

  // 점수
  score: number; // 현재 시도 점수
  bestScore: number; // 이번 게임 최고
  combo: number;
  highestRow: number; // 현재 시도에서 도달한 최고 row (난이도 곡선용 = 그냥 row)

  // 룰: 죽으면 score/combo/위치 리셋. bestScore만 유지.
  // 50초 만료 시 살아있는 시도 점수도 그 시점까지만 인정.

  // 줄들 — index 단조 증가, 화면 밖 row는 폐기.
  rows: Map<number, Row>;
  // 가장 멀리까지 생성된 row index (다음에 생성할 idx = furthest+1)
  furthestRow: number;

  // 팝업
  scorePopups: ScorePopup[];
  comboPopups: ComboPopup[];
  popupId: number;

  // 흔들림 (사망 풍덩)
  shakeUntil: number;
}

export type GamePhase = "info" | "ready" | "play" | "result";
