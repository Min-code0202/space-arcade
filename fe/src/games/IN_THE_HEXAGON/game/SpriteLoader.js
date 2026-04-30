// HEX 스프라이트 매니페스트 — Vite ?url import 패턴.
// 에셋 위치: ../assets/*.png (src/games/IN_THE_HEXAGON/assets/)
// 모든 스프라이트 optional — 없으면 procedural fallback.
// Music Era Tour — Jazz / Classical / Hiphop / Rock / EDM (5 페이즈)

import bgJazzUrl       from '../assets/bg_jazz.png?url'
import bgClassicalUrl  from '../assets/bg_classic.png?url'
import bgHiphopUrl     from '../assets/bg_hiphop.png?url'
import bgRockUrl       from '../assets/bg_rock.png?url'
import bgEdmUrl        from '../assets/bg_edm.png?url'

import cursorJazzUrl       from '../assets/cursor_jazz.png?url'
import cursorClassicalUrl  from '../assets/cursor_classic.png?url'
import cursorHiphopUrl     from '../assets/cursor_hiphop.png?url'
import cursorRockUrl       from '../assets/cursor_rock.png?url'
import cursorEdmUrl        from '../assets/cursor_edm.png?url'

import menuBgUrl        from '../assets/menu_bg-tour.png?url'
import particleWarmUrl  from '../assets/particle_warm.png?url'
import particleStrobeUrl from '../assets/particle_strobe.png?url'
import mascotUrl        from '../assets/mascot.png?url'

const MANIFEST = {
  // 배경 5종 (페이즈별)
  bgJazz:      bgJazzUrl,
  bgClassical: bgClassicalUrl,
  bgHiphop:    bgHiphopUrl,
  bgRock:      bgRockUrl,
  bgEdm:       bgEdmUrl,

  // 플레이어 커서 5종
  cursorJazz:      cursorJazzUrl,
  cursorClassical: cursorClassicalUrl,
  cursorHiphop:    cursorHiphopUrl,
  cursorRock:      cursorRockUrl,
  cursorEdm:       cursorEdmUrl,

  // 메뉴
  menuBg: menuBgUrl,

  // 파티클 — warm (기본 4페이즈) / strobe (EDM)
  particleWarm:   particleWarmUrl,
  particleStrobe: particleStrobeUrl,

  // 중앙 마스코트 (우주비행사 오리너구리 — 전 페이즈 공통)
  mascot: mascotUrl,
}

function loadImage(src) {
  return new Promise(resolve => {
    const img = new Image()
    img.onload  = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

export async function loadSprites() {
  const sprites = {}
  await Promise.all(
    Object.entries(MANIFEST).map(async ([key, src]) => {
      const img = await loadImage(src)
      if (img) sprites[key] = img
    }),
  )
  return sprites
}
