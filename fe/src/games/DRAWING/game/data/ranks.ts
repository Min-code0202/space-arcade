// 등급 호칭 시스템. 라운드 점수(0~100) 또는 평균 점수에 동일 표 적용.
export interface Rank {
  grade: "S" | "A" | "B" | "C" | "D" | "F";
  emoji: string;
  title: string;
  message: string;
}

const TABLE: Array<{ min: number; rank: Rank }> = [
  { min: 95, rank: { grade: "S", emoji: "🏆", title: "그림 천재", message: "그림으로 먹고 사세요!" } },
  { min: 80, rank: { grade: "A", emoji: "🥇", title: "금손", message: "이 정도면 인정합니다" } },
  { min: 60, rank: { grade: "B", emoji: "🥈", title: "꽤 그리는 사람", message: "센스가 있네요" } },
  { min: 40, rank: { grade: "C", emoji: "🥉", title: "평범한 손재주", message: "감은 잡으신 듯" } },
  { min: 20, rank: { grade: "D", emoji: "✏️", title: "연습이 필요해", message: "조금만 더 그려봐요" } },
  { min: 0,  rank: { grade: "F", emoji: "😅", title: "AI 통역사 필요", message: "이게 뭔지 아시는 분?" } },
];

export function rankFor(score: number): Rank {
  return TABLE.find((row) => score >= row.min)!.rank;
}
