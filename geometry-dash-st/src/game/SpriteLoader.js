// ── 에셋 매니페스트 ─────────────────────────────────
// 모든 경로는 /public/assets/ 기준. 키 = 코드에서 참조하는 이름.
const MANIFEST = {
  // 플레이어 (5상태)
  playerRun:    '/assets/player_run.png',
  playerJump:   '/assets/player_jump.png',
  playerFall:   '/assets/player_fall.png',
  playerLand:   '/assets/player_land.png',
  playerFlight: '/assets/player_flight.png',

  // 코어 오브젝트
  block:        '/assets/block.png',
  spike:        '/assets/spike.png',
  coin:         '/assets/coin.png',
  pipe:         '/assets/pipe.png',

  // 신규 오브젝트 스프라이트
  jumpOrb:        '/assets/jump_orb.png',
  astralOrb:      '/assets/astral_orb.png',
  axeBlade:       '/assets/axe_blade.png',
  ghostPillar:    '/assets/ghost_pillar.png',
  fireball:       '/assets/fireball.png',
  lavaPit:        '/assets/lava_pit.png',
  movingPlatform: '/assets/moving_platform.png',

  // 배경 — far(원경) + near(근경) 패럴랙스
  bgNormalFar:  '/assets/bg_normal_far.jpg',
  bgNormalNear: '/assets/bg_normal_near.png',
  bgFlightFar:  '/assets/bg_flight_far.jpg',
  bgFlightNear: '/assets/bg_flight_near.png',
  bgFlipFar:    '/assets/bg_flip_far.jpg',
  bgFlipNear:   '/assets/bg_flip_near.png',
  bgExtremeFar: '/assets/bg_extreme_far.jpg',
  bgExtremeNear:'/assets/bg_extreme_near.png',

  // Gate 전환 오버레이 (페이즈 진입 연출)
  gateNormal:  '/assets/gate_normal.png',
  gateFlight:  '/assets/gate_flight.png',
  gateFlip:    '/assets/gate_flip.png',
  gateExtreme: '/assets/gate_extreme.png',
  gateFinish:  '/assets/gate_finish.png',

  // 바닥/천장 타일 (seamless horizontal tiling)
  floorTile:   '/assets/floor_tile.jpg',
  ceilingTile: '/assets/ceiling_tile.jpg',

  // 메뉴/파티클
  menuBg:       '/assets/menu_bg.jpg',
  particleSpark:'/assets/particle_spark.png',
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
