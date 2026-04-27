// ── 에셋 매니페스트 ─────────────────────────────────
// 모든 경로는 /public/assets/ 기준. 키 = 코드에서 참조하는 이름.
// PNG/JPG → WebP 변환 완료 (29MB → 19MB, 32% 절감). lossless PNG 알파 보존, JPG q85.
// 재변환 시: scripts/convert_assets_to_webp.py 실행.
const MANIFEST = {
  // 플레이어 (5상태)
  playerRun:    '/assets/dash-dash/player_run.webp',
  playerJump:   '/assets/dash-dash/player_jump.webp',
  playerFall:   '/assets/dash-dash/player_fall.webp',
  playerLand:   '/assets/dash-dash/player_land.webp',
  playerFlight: '/assets/dash-dash/player_flight.webp',

  // 코어 오브젝트
  block:        '/assets/dash-dash/block.webp',
  spike:        '/assets/dash-dash/spike.webp',
  coin:         '/assets/dash-dash/coin.webp',
  pipe:         '/assets/dash-dash/pipe.webp',

  // 신규 오브젝트 스프라이트
  jumpOrb:        '/assets/dash-dash/jump_orb.webp',
  astralOrb:      '/assets/dash-dash/astral_orb.webp',
  axeBlade:       '/assets/dash-dash/axe_blade.webp',
  ghostPillar:    '/assets/dash-dash/ghost_pillar.webp',
  fireball:       '/assets/dash-dash/fireball.webp',
  lavaPit:        '/assets/dash-dash/lava_pit.webp',
  movingPlatform: '/assets/dash-dash/moving_platform.webp',

  // 배경 — far(원경) + near(근경) 패럴랙스
  bgNormalFar:  '/assets/dash-dash/bg_normal_far.webp',
  bgNormalNear: '/assets/dash-dash/bg_normal_near.webp',
  bgFlightFar:  '/assets/dash-dash/bg_flight_far.webp',
  bgFlightNear: '/assets/dash-dash/bg_flight_near.webp',
  bgFlipFar:    '/assets/dash-dash/bg_flip_far.webp',
  bgFlipNear:   '/assets/dash-dash/bg_flip_near.webp',
  bgExtremeFar: '/assets/dash-dash/bg_extreme_far.webp',
  bgExtremeNear:'/assets/dash-dash/bg_extreme_near.webp',

  // Gate 전환 오버레이 (페이즈 진입 연출)
  gateNormal:  '/assets/dash-dash/gate_normal.webp',
  gateFlight:  '/assets/dash-dash/gate_flight.webp',
  gateFlip:    '/assets/dash-dash/gate_flip.webp',
  gateExtreme: '/assets/dash-dash/gate_extreme.webp',
  gateFinish:  '/assets/dash-dash/gate_finish.webp',

  // 바닥/천장 타일 (seamless horizontal tiling)
  floorTile:   '/assets/dash-dash/floor_tile.webp',
  ceilingTile: '/assets/dash-dash/ceiling_tile.webp',

  // 메뉴/파티클
  menuBg:       '/assets/dash-dash/menu_bg.webp',
  particleSpark:'/assets/dash-dash/particle_spark.webp',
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
