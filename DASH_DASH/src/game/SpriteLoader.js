// ── 에셋 매니페스트 ─────────────────────────────────
// 모든 경로는 /public/assets/ 기준. 키 = 코드에서 참조하는 이름.
// PNG/JPG → WebP 변환 완료 (29MB → 19MB, 32% 절감). lossless PNG 알파 보존, JPG q85.
// 재변환 시: scripts/convert_assets_to_webp.py 실행.
const MANIFEST = {
  // 플레이어 (5상태)
  playerRun:    '/assets/player_run.webp',
  playerJump:   '/assets/player_jump.webp',
  playerFall:   '/assets/player_fall.webp',
  playerLand:   '/assets/player_land.webp',
  playerFlight: '/assets/player_flight.webp',

  // 코어 오브젝트
  block:        '/assets/block.webp',
  spike:        '/assets/spike.webp',
  coin:         '/assets/coin.webp',
  pipe:         '/assets/pipe.webp',

  // 신규 오브젝트 스프라이트
  jumpOrb:        '/assets/jump_orb.webp',
  astralOrb:      '/assets/astral_orb.webp',
  axeBlade:       '/assets/axe_blade.webp',
  ghostPillar:    '/assets/ghost_pillar.webp',
  fireball:       '/assets/fireball.webp',
  lavaPit:        '/assets/lava_pit.webp',
  movingPlatform: '/assets/moving_platform.webp',

  // 배경 — far(원경) + near(근경) 패럴랙스
  bgNormalFar:  '/assets/bg_normal_far.webp',
  bgNormalNear: '/assets/bg_normal_near.webp',
  bgFlightFar:  '/assets/bg_flight_far.webp',
  bgFlightNear: '/assets/bg_flight_near.webp',
  bgFlipFar:    '/assets/bg_flip_far.webp',
  bgFlipNear:   '/assets/bg_flip_near.webp',
  bgExtremeFar: '/assets/bg_extreme_far.webp',
  bgExtremeNear:'/assets/bg_extreme_near.webp',

  // Gate 전환 오버레이 (페이즈 진입 연출)
  gateNormal:  '/assets/gate_normal.webp',
  gateFlight:  '/assets/gate_flight.webp',
  gateFlip:    '/assets/gate_flip.webp',
  gateExtreme: '/assets/gate_extreme.webp',
  gateFinish:  '/assets/gate_finish.webp',

  // 바닥/천장 타일 (seamless horizontal tiling)
  floorTile:   '/assets/floor_tile.webp',
  ceilingTile: '/assets/ceiling_tile.webp',

  // 메뉴/파티클
  menuBg:       '/assets/menu_bg.webp',
  particleSpark:'/assets/particle_spark.webp',
};

function loadImage(src) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload  = () => resolve(img);
    img.onerror = () => { console.warn(`[SpriteLoader] 로드 실패: ${src}`); resolve(null); };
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
