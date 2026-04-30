// ── 에셋 매니페스트 ─────────────────────────────────
// Vite ?url import 패턴 — 빌드 시 hash 들어간 정적 자산 URL 생성.
// 에셋 위치: ../assets/*.webp (src/games/DASH_DASH/assets/, public/이 아님).
// 다른 게임들과 일관 (CARROT_RAID, BUBBLE_BOOM 등도 동일 src/{game}/assets/ 패턴).

import playerRunUrl     from '../assets/player_run.webp?url'
import playerJumpUrl    from '../assets/player_jump.webp?url'
import playerFallUrl    from '../assets/player_fall.webp?url'
import playerLandUrl    from '../assets/player_land.webp?url'
import playerFlightUrl  from '../assets/player_flight.webp?url'

import blockUrl         from '../assets/block.webp?url'
import spikeUrl         from '../assets/spike.webp?url'
import coinUrl          from '../assets/coin.webp?url'
import pipeUrl          from '../assets/pipe.webp?url'

import jumpOrbUrl       from '../assets/jump_orb.webp?url'
import astralOrbUrl     from '../assets/astral_orb.webp?url'
import axeBladeUrl      from '../assets/axe_blade.webp?url'
import ghostPillarUrl   from '../assets/ghost_pillar.webp?url'
import fireballUrl      from '../assets/fireball.webp?url'
import lavaPitUrl       from '../assets/lava_pit.webp?url'
import movingPlatformUrl from '../assets/moving_platform.webp?url'

import bgNormalFarUrl   from '../assets/bg_normal_far.webp?url'
import bgNormalNearUrl  from '../assets/bg_normal_near.webp?url'
import bgFlightFarUrl   from '../assets/bg_flight_far.webp?url'
import bgFlightNearUrl  from '../assets/bg_flight_near.webp?url'
import bgFlipFarUrl     from '../assets/bg_flip_far.webp?url'
import bgFlipNearUrl    from '../assets/bg_flip_near.webp?url'
import bgExtremeFarUrl  from '../assets/bg_extreme_far.webp?url'
import bgExtremeNearUrl from '../assets/bg_extreme_near.webp?url'

import gateNormalUrl    from '../assets/gate_normal.webp?url'
import gateFlightUrl    from '../assets/gate_flight.webp?url'
import gateFlipUrl      from '../assets/gate_flip.webp?url'
import gateExtremeUrl   from '../assets/gate_extreme.webp?url'
import gateFinishUrl    from '../assets/gate_finish.webp?url'

import floorTileUrl     from '../assets/floor_tile.webp?url'
import ceilingTileUrl   from '../assets/ceiling_tile.webp?url'

import menuBgUrl        from '../assets/menu_bg.webp?url'
import particleSparkUrl from '../assets/particle_spark.webp?url'

const MANIFEST = {
  // 플레이어 (5상태)
  playerRun:    playerRunUrl,
  playerJump:   playerJumpUrl,
  playerFall:   playerFallUrl,
  playerLand:   playerLandUrl,
  playerFlight: playerFlightUrl,

  // 코어 오브젝트
  block:        blockUrl,
  spike:        spikeUrl,
  coin:         coinUrl,
  pipe:         pipeUrl,

  // 신규 오브젝트 스프라이트
  jumpOrb:        jumpOrbUrl,
  astralOrb:      astralOrbUrl,
  axeBlade:       axeBladeUrl,
  ghostPillar:    ghostPillarUrl,
  fireball:       fireballUrl,
  lavaPit:        lavaPitUrl,
  movingPlatform: movingPlatformUrl,

  // 배경 — far(원경) + near(근경) 패럴랙스
  bgNormalFar:  bgNormalFarUrl,
  bgNormalNear: bgNormalNearUrl,
  bgFlightFar:  bgFlightFarUrl,
  bgFlightNear: bgFlightNearUrl,
  bgFlipFar:    bgFlipFarUrl,
  bgFlipNear:   bgFlipNearUrl,
  bgExtremeFar: bgExtremeFarUrl,
  bgExtremeNear:bgExtremeNearUrl,

  // Gate 전환 오버레이 (페이즈 진입 연출)
  gateNormal:  gateNormalUrl,
  gateFlight:  gateFlightUrl,
  gateFlip:    gateFlipUrl,
  gateExtreme: gateExtremeUrl,
  gateFinish:  gateFinishUrl,

  // 바닥/천장 타일 (seamless horizontal tiling)
  floorTile:   floorTileUrl,
  ceilingTile: ceilingTileUrl,

  // 메뉴/파티클
  menuBg:        menuBgUrl,
  particleSpark: particleSparkUrl,
}

function loadImage(src) {
  return new Promise(resolve => {
    const img = new Image()
    img.onload  = () => resolve(img)
    img.onerror = () => { console.warn(`[SpriteLoader] 로드 실패: ${src}`); resolve(null) }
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
