// 모든 스프라이트 optional. 없으면 procedural fallback.
// Music Era Tour — Jazz / Classical / Hiphop / Rock / EDM (5 페이즈)
// 실제 파일은 /music_asset/ 에 위치 — 사용자 생성 파일명 그대로 사용.
const MANIFEST = {
  // 배경 5종 (페이즈별)
  bgJazz:      '/music_asset/bg_jazz.png',
  bgClassical: '/music_asset/bg_classic.png',
  bgHiphop:    '/music_asset/bg_hiphop.png',
  bgRock:      '/music_asset/bg_rock.png',
  bgEdm:       '/music_asset/bg_edm.png',

  // 플레이어 커서 5종
  cursorJazz:      '/music_asset/cursor_jazz.png',
  cursorClassical: '/music_asset/cursor_classic.png',
  cursorHiphop:    '/music_asset/cursor_hiphop.png',
  cursorRock:      '/music_asset/cursor_rock.png',
  cursorEdm:       '/music_asset/cursor_edm.png',

  // 메뉴
  menuBg: '/music_asset/menu_bg-tour.png',

  // 파티클 — warm (기본 Jazz/Classical/Hiphop/Rock) / strobe (EDM)
  particleWarm:   '/music_asset/particle_warm.png',
  particleStrobe: '/music_asset/particle_strobe.png',

  // 중앙 마스코트 (우주비행사 오리너구리 — 전 페이즈 공통)
  mascot: '/music_asset/mascot.png',
};

function loadImage(src) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload  = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function loadSprites() {
  const sprites = {};
  await Promise.all(
    Object.entries(MANIFEST).map(async ([key, src]) => {
      const img = await loadImage(src);
      if (img) sprites[key] = img;
    }),
  );
  return sprites;
}
