import {
  BLOCK_TAP_COST,
  BOMB_BLAST_RADIUS,
  BOMB_RING_DELAY_MS,
  CLUSTER_MAX_SAND,
  CLUSTER_RING_DELAY_MS,
  GRID_WIDTH,
  MAGMA_STUN_MS,
  VISUAL_FALL_BLOCKS_PER_SEC,
} from "./constants";
import { MapGenerator } from "./MapGenerator";
import type { BlockType, Cell, DrillDownResult } from "./types";

/**
 * 캐릭터 시각 상태.
 *  - idle: 정적
 *  - drillingDown / drillingSide: 최근 굴착 입력 직후(짧은 시간 윈도우)
 *  - falling: depth가 visualDepth보다 충분히 앞서 있음(낙하 보간 중)
 *  - stunned: 마그마 스턴
 * facing은 drillingSide / 마지막 좌우 입력에 따라 결정.
 */
export type PlayerPose =
  | "idle"
  | "drillingDown"
  | "drillingSide"
  | "falling"
  | "stunned";

export interface PlayerVisualState {
  pose: PlayerPose;
  facing: "left" | "right";
}

/** 굴착 입력 후 drilling 포즈를 유지하는 시간(ms). */
const DRILL_POSE_WINDOW_MS = 220;
/** depth - visualDepth가 이 이상이면 falling 포즈로 전환. */
const FALL_POSE_THRESHOLD = 0.45;

/**
 * 굴착 게임 권위 상태.
 *
 * [좌표]
 *  - depth: 플레이어가 딛고 선 row 인덱스(=발 아래 블록의 row).
 *  - 플레이어 시각 행 = depth-1 (드릴로 통과한 빈 셀)
 *  - 굴착 대상:
 *    · 아래(S):  (playerCol, depth)
 *    · 왼쪽(A): (playerCol-1, depth-1)   — 같은 행 옆 벽
 *    · 오른쪽(D):(playerCol+1, depth-1)
 *  - visualDepth: 부동 보간값 — depth로 부드럽게 lerp되어 떨어지는 효과.
 *
 * [파괴 모드]
 *  - SAND: 4방향 동종 클러스터(캡 20, ring 단위 시간차) — 유일 연쇄 블록
 *  - DIRT / ROCK / HARD: 단일 파괴
 *  - BOMB: 3x3 BFS 도미노(ring 단위 시간차)
 *  - MAGMA: 단일, 통과 + 스턴
 *  - BEDROCK: 절대 불가
 *
 * [좌우 입력 정책]
 *  좌우는 "옆 벽 굴착". 부서져도 플레이어 위치는 유지(이동 없음).
 *  단, 옆 굴착으로 발 아래 칸이 비면 autoFall로 떨어짐(BOMB 폭발 등).
 *  옆 셀이 이미 EMPTY면 아무 일도 안 함.
 */
export class GameState {
  readonly mapGen: MapGenerator;
  playerCol: number;
  depth: number;
  visualDepth: number;
  stunUntil: number;

  private destructionEvents: Array<{ col: number; depth: number; type: BlockType; bomb: boolean; delayMs: number }> = [];
  private flashEvents: Array<{ col: number; depth: number; big: boolean; delayMs: number }> = [];
  private shakeTriggered = false;
  private readonly rows: Map<number, Cell[]> = new Map();
  private lastInputAction: "down" | "left" | "right" | null = null;
  private lastInputAt = 0;
  private facing: "left" | "right" = "right";

  constructor(seed: number) {
    this.mapGen = new MapGenerator(seed);
    this.playerCol = Math.floor(GRID_WIDTH / 2);
    this.depth = 0;
    this.visualDepth = 0;
    this.stunUntil = 0;
  }

  getRow(depth: number): Cell[] {
    let row = this.rows.get(depth);
    if (!row) {
      row = this.mapGen.generateRow(depth);
      this.rows.set(depth, row);
    }
    return row;
  }

  isStunned(now: number): boolean {
    return now < this.stunUntil;
  }

  // ============================================================
  //  입력 — 옆은 이동 없음, 아래만 이동(낙하)
  // ============================================================

  moveLeft(now: number): void {
    this.lastInputAction = "left";
    this.lastInputAt = now;
    this.facing = "left";
    // 표면(depth=0)에선 옆 벽이 없으므로 굴착 없이 슬라이드만. 한 칸이라도 내려가면 기존 옆벽 굴착.
    if (this.depth === 0) {
      if (this.playerCol > 0) this.playerCol -= 1;
      return;
    }
    this.tryDrillAt(now, this.playerCol - 1, this.depth - 1, false);
  }

  moveRight(now: number): void {
    this.lastInputAction = "right";
    this.lastInputAt = now;
    this.facing = "right";
    if (this.depth === 0) {
      if (this.playerCol < GRID_WIDTH - 1) this.playerCol += 1;
      return;
    }
    this.tryDrillAt(now, this.playerCol + 1, this.depth - 1, false);
  }

  drillDown(now: number): void {
    this.lastInputAction = "down";
    this.lastInputAt = now;
    this.tryDrillAt(now, this.playerCol, this.depth, true);
  }

  getVisualState(now: number): PlayerVisualState {
    if (this.isStunned(now)) {
      return { pose: "stunned", facing: this.facing };
    }
    if (this.depth - this.visualDepth > FALL_POSE_THRESHOLD) {
      return { pose: "falling", facing: this.facing };
    }
    const sinceInput = now - this.lastInputAt;
    if (sinceInput < DRILL_POSE_WINDOW_MS && this.lastInputAction !== null) {
      if (this.lastInputAction === "down") return { pose: "drillingDown", facing: this.facing };
      return { pose: "drillingSide", facing: this.lastInputAction };
    }
    return { pose: "idle", facing: this.facing };
  }

  /**
   * 특정 (col, depth) 셀을 1회 굴착 시도.
   * advance=true(=S 하강): 파괴 시 플레이어가 그 셀로 내려감 후 autoFall.
   * advance=false(=A/D 옆): 위치 변하지 않음. 단 발 아래가 비면 autoFall로 떨어짐.
   */
  private tryDrillAt(now: number, col: number, depth: number, advance: boolean): void {
    if (this.isStunned(now)) return;
    if (col < 0 || col >= GRID_WIDTH) return;
    if (depth < 0) return;

    const cell = this.getRow(depth)[col];

    if (cell.type === "EMPTY") {
      if (advance) {
        this.depth = depth + 1;
      } else {
        // 옆이 비었으면 그쪽으로 이동
        this.playerCol = col;
      }
      this.autoFall();
      return;
    }

    if (cell.type === "BEDROCK") return;

    if (cell.type === "MAGMA") {
      this.stunUntil = now + MAGMA_STUN_MS;
      cell.type = "EMPTY";
      cell.tapCount = 0;
      if (advance) {
        this.depth = depth + 1;
      }
      this.autoFall();
      return;
    }

    cell.tapCount += 1;
    if (cell.tapCount >= BLOCK_TAP_COST[cell.type]) {
      if (cell.type === "BOMB") {
        this.destroyBombChain(col, depth);
      } else if (cell.type === "SAND") {
        this.flashEvents.push({ col, depth, big: false, delayMs: 0 });
        this.destroyCluster(col, depth, "SAND");
      } else {
        // DIRT / ROCK / HARD: 단일 파괴
        this.consumeBlock(cell, col, depth, false, 0);
      }
      if (advance) {
        this.depth = depth + 1;
      }
      this.autoFall();
    }
  }

  // ============================================================
  //  파괴 BFS — ring 단위 delayMs (chain wave)
  // ============================================================

  private destroyCluster(startCol: number, startDepth: number, type: BlockType): void {
    type Pos = { col: number; depth: number };
    let frontier: Pos[] = [{ col: startCol, depth: startDepth }];
    const visited = new Set<string>();
    const key = (c: number, d: number) => `${c}:${d}`;
    let destroyed = 0;
    let ring = 0;

    while (frontier.length > 0 && destroyed < CLUSTER_MAX_SAND) {
      const next: Pos[] = [];
      const delayMs = ring * CLUSTER_RING_DELAY_MS;

      for (const pos of frontier) {
        if (destroyed >= CLUSTER_MAX_SAND) break;
        const k = key(pos.col, pos.depth);
        if (visited.has(k)) continue;
        visited.add(k);

        const cell = this.getRow(pos.depth)[pos.col];
        if (cell.type !== type) continue;

        this.consumeBlock(cell, pos.col, pos.depth, false, delayMs);
        destroyed++;

        const neighbors: Array<[number, number]> = [
          [pos.col - 1, pos.depth],
          [pos.col + 1, pos.depth],
          [pos.col, pos.depth - 1],
          [pos.col, pos.depth + 1],
        ];
        for (const [nc, nd] of neighbors) {
          if (nc < 0 || nc >= GRID_WIDTH || nd < 0) continue;
          if (visited.has(key(nc, nd))) continue;
          next.push({ col: nc, depth: nd });
        }
      }

      frontier = next;
      ring++;
    }
  }

  private destroyBombChain(startCol: number, startDepth: number): void {
    type Pos = { col: number; depth: number };
    let frontier: Pos[] = [{ col: startCol, depth: startDepth }];
    const visited = new Set<string>();
    const key = (c: number, d: number) => `${c}:${d}`;
    let ring = 0;

    while (frontier.length > 0) {
      const next: Pos[] = [];
      const delayMs = ring * BOMB_RING_DELAY_MS;

      for (const pos of frontier) {
        const k = key(pos.col, pos.depth);
        if (visited.has(k)) continue;
        visited.add(k);

        const cell = this.getRow(pos.depth)[pos.col];
        if (cell.type === "EMPTY") continue;
        if (cell.type === "BEDROCK") continue;

        const wasBomb = cell.type === "BOMB";
        this.consumeBlock(cell, pos.col, pos.depth, true, delayMs);

        if (!wasBomb) continue;

        this.flashEvents.push({ col: pos.col, depth: pos.depth, big: true, delayMs });

        for (let dr = -BOMB_BLAST_RADIUS; dr <= BOMB_BLAST_RADIUS; dr++) {
          for (let dc = -BOMB_BLAST_RADIUS; dc <= BOMB_BLAST_RADIUS; dc++) {
            if (dr === 0 && dc === 0) continue;
            const r = pos.depth + dr;
            const c = pos.col + dc;
            if (r < 0 || c < 0 || c >= GRID_WIDTH) continue;
            if (visited.has(key(c, r))) continue;
            next.push({ col: c, depth: r });
          }
        }
      }

      frontier = next;
      ring++;
    }

    this.shakeTriggered = true;
  }

  private consumeBlock(cell: Cell, col: number, depth: number, fromBomb: boolean, delayMs: number): void {
    if (cell.type === "EMPTY" || cell.type === "BEDROCK") return;
    // 광물 블록 / 보너스 점수 기능 제거됨
    this.destructionEvents.push({
      col,
      depth,
      type: cell.type,
      bomb: fromBomb,
      delayMs,
    });
    cell.type = "EMPTY";
    cell.tapCount = 0;
  }

  private autoFall(): void {
    while (true) {
      const cell = this.getRow(this.depth)[this.playerCol];
      if (cell.type !== "EMPTY") break;
      this.depth++;
    }
  }

  // ============================================================
  //  매 프레임
  // ============================================================

  tickVisuals(dt: number): void {
    const diff = this.depth - this.visualDepth;
    if (Math.abs(diff) < 0.001) {
      this.visualDepth = this.depth;
      return;
    }
    const step = VISUAL_FALL_BLOCKS_PER_SEC * dt;
    this.visualDepth += Math.sign(diff) * Math.min(Math.abs(diff), step);
  }

  drainDestructionEvents() {
    const events = this.destructionEvents;
    this.destructionEvents = [];
    return events;
  }

  drainFlashEvents() {
    const events = this.flashEvents;
    this.flashEvents = [];
    return events;
  }

  consumeShake(): boolean {
    if (!this.shakeTriggered) return false;
    this.shakeTriggered = false;
    return true;
  }

  toResult(reachedTimeLimit: boolean): DrillDownResult {
    return {
      finalDepth: this.depth,
      reachedTimeLimit,
      score: this.depth,
    };
  }
}
