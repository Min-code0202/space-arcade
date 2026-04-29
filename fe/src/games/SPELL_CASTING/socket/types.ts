/**
 * SPELL_CASTING STOMP 페이로드 타입.
 * BE `domain/spellcasting/dto/{inbound,outbound}/` 와 1:1 매칭.
 */

export interface SpellCastingStartPayload {
  serverStartAt: number;
  durationSec: number;
  seed: number;
  comboCap: number;
  sequenceLengthBase: number;
  sequenceLengthMax: number;
  sequenceLengthStepDivisor: number;
}

export interface SpellCastingProgressPayload {
  /** 클라이언트 누적 점수. BE @Valid: 0 ~ 200,000. */
  score: number;
}

export interface SpellCastingLeaderboardEntry {
  userId: string;
  nickname: string;
  score: number;
  rank: number;
  isMe: boolean;
}

export interface SpellCastingLeaderboardPayload {
  leader: SpellCastingLeaderboardEntry | null;
  neighbors: SpellCastingLeaderboardEntry[];
  myRank: number;
  totalPlayers: number;
  serverTime: number;
}

export interface SpellCastingEndPayload {
  rankings: Array<{
    userId: string;
    nickname: string;
    score: number;
    rank: number;
    detail: string;
  }>;
  endedAt: number;
}

/** STOMP envelope 공통 형식 (다른 게임들과 동일). */
export interface StompEnvelope<T = unknown> {
  eventType: string;
  payload: T;
}
