import { type ReactElement } from "react";

/**
 * 오른쪽 사이드바 — 플레이어 깊이 현황.
 *
 * 셋업이 자유로워 데이터 소스는 prop으로 받음:
 *  - entries: 모든 플레이어의 현재 깊이
 *  - myNickname: 내 행 하이라이트용
 *
 * 정렬은 깊이 내림차순. 빈 entries면 "혼자 굴착 중…" 표시.
 */
export interface RankingEntry {
  nickname: string;
  depth: number;
}

export function RankingSidebar({
  entries,
  myNickname,
}: {
  entries: RankingEntry[];
  myNickname: string;
}): ReactElement {
  const sorted = [...entries].sort((a, b) => b.depth - a.depth);
  const maxDepth = Math.max(1, ...sorted.map((e) => e.depth));

  return (
    <div
      style={{
        width: 200,
        height: "100%",
        background: "linear-gradient(180deg, rgba(28,18,10,0.92) 0%, rgba(18,10,6,0.96) 100%)",
        border: "1px solid #c89060",
        borderRadius: 4,
        padding: 12,
        boxSizing: "border-box",
        color: "#fbe6c8",
        fontFamily: "Pretendard, sans-serif",
        overflowY: "auto",
      }}
    >
      <div
        style={{
          fontSize: 11,
          letterSpacing: 2,
          color: "#ffd166",
          marginBottom: 8,
          textTransform: "uppercase",
        }}
      >
        ⛏ Live Depth
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {sorted.length === 0 ? (
          <div style={{ fontSize: 12, opacity: 0.7 }}>혼자 굴착 중…</div>
        ) : (
          sorted.map((e, i) => {
            const isMe = e.nickname === myNickname;
            const pct = Math.min(1, e.depth / maxDepth);
            return (
              <div
                key={e.nickname}
                style={{
                  position: "relative",
                  padding: "4px 6px",
                  background: isMe ? "rgba(255,209,102,0.18)" : "rgba(255,255,255,0.04)",
                  borderLeft: isMe ? "2px solid #ffd166" : "2px solid transparent",
                  borderRadius: 3,
                  fontSize: 12,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <span style={{ color: "#ffd166", fontWeight: 700, width: 18 }}>
                    {i + 1}
                  </span>
                  <span
                    style={{
                      flex: 1,
                      marginLeft: 6,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      fontWeight: isMe ? 700 : 400,
                    }}
                  >
                    {e.nickname}
                  </span>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>
                    {e.depth}m
                  </span>
                </div>
                <div
                  style={{
                    marginTop: 3,
                    height: 3,
                    background: "rgba(255,255,255,0.07)",
                    borderRadius: 2,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${pct * 100}%`,
                      height: "100%",
                      background: isMe ? "#ffd166" : "#c89060",
                      transition: "width 200ms ease-out",
                    }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
