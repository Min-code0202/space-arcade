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
  /** 상위 N등 (현재 4명). 자기 포함될 수 있고, 그 경우 isMe=true. */
  top: SpellCastingLeaderboardEntry[];
  /** 자기가 top 밖일 때만 채워짐. top에 있으면 null. ⋮ divider 후 별도 표시. */
  myRow: SpellCastingLeaderboardEntry | null;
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
