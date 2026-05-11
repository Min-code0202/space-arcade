// 디자인 토큰 — 이집트 벽화 톤 (papyrus + gold + lapis + dark ink).
// DASH/HEXA/PLAGUE 패턴 일치.

export const FONT_DISPLAY = "'Cinzel', 'Malgun Gothic', '맑은 고딕', sans-serif"
export const FONT_NUMERIC = "'DotGothic16', 'Malgun Gothic', '맑은 고딕', monospace"

export const SHADOW_TEXT = '1px 1px 0 rgba(0,0,0,0.9), 2px 2px 0 rgba(0,0,0,0.55)'

export const PANEL_BG     = 'rgba(28,16,8,0.82)'
export const PANEL_BORDER = 'rgba(212,170,90,0.45)'

// 이집트 팔레트
export const COLOR = {
  papyrus:   '#e6c98a',  // 양피지 베이스
  papyrusHi: '#f5dfa6',  // 옅은 양피지
  gold:      '#d4a857',  // 황금 (라벨/강조)
  goldHi:    '#ffd86b',  // 강한 황금 (TARGET 점수)
  lapis:     '#3a5a8a',  // 청금석 (보조 강조)
  ink:       '#3a1808',  // 어두운 잉크 (라인/숫자)
  blood:     '#8a2418',  // 봉랍 톤 (실패/위험)
  shadow:    '#1a0e08',
}

// 양궁 ring 색 (10/9/8/7/6/5/4/3/2/1점)
// 표준 양궁 색: gold(10,9) red(8,7) blue(6,5) black(4,3) white(2,1)
// 이집트 톤으로 변형: gold + amber + lapis + ink + papyrus
export const RING_COLORS = [
  '#ffd86b', '#ffd86b',   // 10, 9 — gold
  '#d4a857', '#d4a857',   //  8, 7 — amber
  '#3a5a8a', '#3a5a8a',   //  6, 5 — lapis
  '#3a1808', '#3a1808',   //  4, 3 — ink
  '#e6c98a', '#e6c98a',   //  2, 1 — papyrus
] as const
