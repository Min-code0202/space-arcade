// 디자인 토큰 — DASH_DASH 패턴 모방.
// 디스플레이 텍스트(라벨/타이틀)는 Cinzel 세리프, 숫자는 DotGothic16 픽셀.
// 약방 톤(amber/sepia) 기반.

export const FONT_DISPLAY = "'Cinzel', 'Malgun Gothic', '맑은 고딕', sans-serif"
export const FONT_NUMERIC = "'DotGothic16', 'Malgun Gothic', '맑은 고딕', monospace"

export const SHADOW_TEXT    = '1px 1px 0 rgba(0,0,0,0.9), 2px 2px 0 rgba(0,0,0,0.55)'
export const SHADOW_OUTLINE = '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 2px 2px 2px rgba(0,0,0,0.6)'

export const PANEL_BG     = 'rgba(10,6,2,0.78)'
export const PANEL_BORDER = 'rgba(212,160,106,0.4)'

// 약방 팔레트
export const COLOR = {
  amber:     '#d4a06a',  // primary accent (라벨)
  amberHi:   '#ffd060',  // 강조 (TARGET 숫자)
  cream:     '#f5e6c8',  // 본문 텍스트
  parchment: '#fde8c0',  // 옅은 본문
  blood:     '#8a1818',  // 봉랍 / 위험
  bloodHi:   '#e53e3e',  // 긴급 (시간 ↓)
  ink:       '#3a1808',  // 라벨 위 잉크 (어두운 갈색)
  shadow:    '#1a0e08',
}

// 클램프된 폰트 사이즈 (16:9 박스 cqh 기반)
export const fsize = (px: number): string => {
  const minPx = Math.max(10, Math.round(px * 0.72))
  const ideal = (px / 540 * 100).toFixed(2)
  const maxPx = Math.round(px * 1.6)
  return `clamp(${minPx}px, ${ideal}cqh, ${maxPx}px)`
}
