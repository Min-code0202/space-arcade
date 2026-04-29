// END_MINIGAME 단계에서 raw 점수 대신 보낼 "공정 점수" 환산.
// 게임마다 metric scale이 달라도 (HEXAGON 5000 vs MZ_TYPING 200 등)
// 플랫폼 zIncrBy 합산 시 게임별 가중치가 왜곡되지 않도록
// "1등 N점 ~ N등 1점" 으로 통일된 분포로 환산.
//
// 참고: 본인 담당(DASH_DASH / IN_THE_HEXAGON)에서만 사용. 다른 게임은 자체 결정.

export interface RankParticipant {
  nickname: string
  rank: number
  score?: number
}

/**
 * 참가자 N명 중 내가 k등이면 `N - k + 1`.
 * - 1등 → N점, N등 → 1점.
 * - participants 비었거나 내 nickname 못 찾으면 1 (혼자/꼴등 fallback).
 */
export function rankBasedScore(
  participants: RankParticipant[] | null | undefined,
  myNickname: string,
): number {
  if (!participants || participants.length === 0) return 1
  const me = participants.find((p) => p.nickname === myNickname)
  const myRank = me?.rank ?? participants.length   // fallback: 꼴등
  return Math.max(1, participants.length - myRank + 1)
}
