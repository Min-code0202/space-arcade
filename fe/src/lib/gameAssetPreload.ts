// 게임별 자산 prefetch — GAME_LOAD 도착 시점에 호출.
// 슬롯+포탈 9.4초 + 이후 라운드 동안 백그라운드에서 다운로드 → mount 시점엔 HTTP 캐시 적중.
//
// 자산 URL 상수만 main 번들에 들어옴 (수십 줄 string 배열, 사이즈 영향 미미).
// 게임 모듈 자체는 여전히 lazy chunk.

import { GAME_ASSETS as CARROT_IMAGES, SOUND_ASSET_PATHS as CARROT_SOUNDS } from "../games/CARROT_RAID/config/gameAssets";
import { PLUM_BLOSSOM_ASSETS, PLUM_BLOSSOM_SOUNDS } from "../games/PLUM_BLOSSOM_SLASH/assets";
import { BUBBLE_BOOM_ASSETS, BUBBLE_BOOM_SOUNDS } from "../games/BUBBLE_BOOM/assets";
import { MIRROR_TYPING_ASSETS, MIRROR_TYPING_SOUNDS } from "../games/MIRROR_TYPING/assets";
import { PLAGUE_APOTHECARY_ASSETS, PLAGUE_APOTHECARY_SOUNDS } from "../games/PLAGUE_APOTHECARY/assets";
import { GAME_ASSETS as BULLET_IMAGES } from "../games/BULLET_DODGE/render/assetRegistry";
import { AUDIO_ASSETS as BULLET_AUDIO } from "../games/BULLET_DODGE/audio/audioRegistry";
import { DASH_DASH_ASSETS } from "../games/DASH_DASH/cdn";
import { ASSETS as SPELL_ASSETS } from "../games/SPELL_CASTING/assetRegistry";
import { SOUND_URLS as WORD_SOUNDS } from "../games/WORD_MEMORY/assets/cdn";
import { IN_THE_HEXAGON_ASSETS } from "../games/IN_THE_HEXAGON/cdn";
import {
  ELEMENT_IMAGES as ELEMENT_CLASH_IMAGES,
  BACKGROUND_IMAGE as ELEMENT_CLASH_BG,
  BGM_URL as ELEMENT_CLASH_BGM,
} from "../games/ELEMENT_CLASH/assets";
import { FROG_HOP_ASSETS, FROG_HOP_AUDIO } from "../games/FROG_HOP/render/assetRegistry";
import { GAME_FILES as SLOT_GAME_FILES, slotIconUrl } from "../components/SlotReveal";
import { RA_FALL_ASSETS, RA_FALL_SOUNDS } from "../games/RA_FALL/assets";
import { DRAWING_MODEL_FILES, DRAWING_SOUNDS } from "../games/DRAWING/assets";
import { AUDIO_URLS as DRILL_AUDIO_URLS, SPRITE_URLS as DRILL_SPRITE_URLS } from "../games/DRILL_DOWN/cdn";

// 중첩된 객체에서 모든 string 값을 평탄화.
function flattenUrls(obj: unknown): string[] {
  if (typeof obj === "string") return [obj];
  if (obj && typeof obj === "object") {
    return Object.values(obj as Record<string, unknown>).flatMap(flattenUrls);
  }
  return [];
}

// gameType → 사전 다운로드할 URL 리스트.
// HEXAGON BGM(15트랙 ~90MB)은 너무 커서 제외 — 게임 mount 시 자체 lazy load.
const PRELOAD_REGISTRY: Record<string, string[]> = {
  CARROT_RAID: [...flattenUrls(CARROT_IMAGES), ...flattenUrls(CARROT_SOUNDS)],
  PLUM_BLOSSOM_SLASH: [...flattenUrls(PLUM_BLOSSOM_ASSETS), ...flattenUrls(PLUM_BLOSSOM_SOUNDS)],
  BUBBLE_BOOM: [...flattenUrls(BUBBLE_BOOM_ASSETS), ...flattenUrls(BUBBLE_BOOM_SOUNDS)],
  MIRROR_TYPING: [...flattenUrls(MIRROR_TYPING_ASSETS), ...flattenUrls(MIRROR_TYPING_SOUNDS)],
  PLAGUE_APOTHECARY: [...flattenUrls(PLAGUE_APOTHECARY_ASSETS), ...flattenUrls(PLAGUE_APOTHECARY_SOUNDS)],
  BULLET_DODGE: [...flattenUrls(BULLET_IMAGES), ...flattenUrls(BULLET_AUDIO)],
  DASH_DASH: flattenUrls(DASH_DASH_ASSETS),
  SPELL_CASTING: flattenUrls(SPELL_ASSETS),
  WORD_MEMORY: flattenUrls(WORD_SOUNDS),
  IN_THE_HEXAGON: flattenUrls(IN_THE_HEXAGON_ASSETS), // 스프라이트만, BGM 제외
  ELEMENT_CLASH: [
    ...flattenUrls(ELEMENT_CLASH_IMAGES),
    ELEMENT_CLASH_BG,
    ELEMENT_CLASH_BGM,
  ],
  RA_FALL: [...flattenUrls(RA_FALL_ASSETS), ...flattenUrls(RA_FALL_SOUNDS)],
  FROG_HOP: [...flattenUrls(FROG_HOP_ASSETS), ...flattenUrls(FROG_HOP_AUDIO)],
  // DRAWING — TF.js 모델 shard들(약 5.3MB) + BGM. 슬롯+포탈 9.4s 동안 백그라운드 다운로드되어
  // mount 시 HTTP 캐시 적중 → "AI 모델 로딩 중" 화면 거의 안 보임.
  DRAWING: [...DRAWING_MODEL_FILES, ...flattenUrls(DRAWING_SOUNDS)],
  // MZ_TYPING, DRILL_DOWN — 외부 자산 없음 (텍스트/캔버스 도형). 등록 불필요.
  DRILL_DOWN: [...flattenUrls(DRILL_AUDIO_URLS), ...flattenUrls(DRILL_SPRITE_URLS)],
  // MZ_TYPING — 외부 자산 없음 (텍스트/캔버스 도형). 등록 불필요.
  // DRAWING — TF.js 모델 shard들이 동적 로드라 prefetch 어려움. BGM 정도만 추후 추가 가능.
};

// 공통 자산 — 슬롯/포탈 전환에 쓰여 GAME_LOAD 즉시 prefetch 필요.
// PortalTransition mount 시점엔 warp.mp3가 캐시에 있어야 즉시 재생.
// 슬롯 아이콘들도 포함 — slot reveal 시작 전에 캐시되면 첫 회전부터 깔끔.
const SLOT_ICON_BASE = "https://d2org2i71ujebd.cloudfront.net/common/slot_asset"
const SLOT_ICONS = [
  "bullet_dodge", "mz_typing", "word_memory", "carrot_raid",
  "plum_blossom_slash", "dash_dash", "in_the_hexagon",
  "bubble_boom", "mirror_typing", "spell_casting",
  "plague_apothecary", "frog_hop", "ra_fall",
  // DRAWING은 lower_snake가 아닌 camelCase 파일명 (drawAI.webp / drawAI.png)
  "drawAI",
].map((name) => `${SLOT_ICON_BASE}/${name}.webp`)

const COMMON_PRELOAD: string[] = [
  "https://d2org2i71ujebd.cloudfront.net/common/portal_assets/warp.mp3",
  // 이전: wormhole_*.mp4 (<video>) — 사용자별 다운로드 시간 차이로 시작 시점 어긋남.
  // GIF는 첫 프레임 표시되는 즉시 mount되므로 사용자 간 동기화 안정성 ↑.
  "https://d2org2i71ujebd.cloudfront.net/common/portal_assets/warp1.gif",
  "https://d2org2i71ujebd.cloudfront.net/common/portal_assets/warp2.gif",
  "https://d2org2i71ujebd.cloudfront.net/common/portal_assets/warp3.gif",
  // ELEMENT_CLASH는 element/slot-logo.png 별도 경로 (SlotReveal에 특수 분기 있음)
  "https://d2org2i71ujebd.cloudfront.net/element/slot-logo.png",
  ...SLOT_ICONS,
];

// 슬롯 머신 아이콘 — 모든 게임의 default+nuki variant. 새 게임 추가 시 SlotReveal.GAME_FILES에만 등록하면
// 이 리스트에 자동 포함. 슬롯 회전 시작 전에 캐시 적중 보장해 첫 게임에서도 로고 표시.
const SLOT_ICON_PRELOAD: string[] = (() => {
  const urls = new Set<string>();
  for (const name of Object.values(SLOT_GAME_FILES)) {
    urls.add(slotIconUrl(name, "default"));
    urls.add(slotIconUrl(name, "nuki"));
  }
  // element_clash는 slotIconUrl 내부에서 별도 경로로 매핑되므로 위 loop가 동일 결과 반환.
  return Array.from(urls);
})();

// 같은 URL을 중복 prefetch 안 하도록 메모리.
const requested = new Set<string>();

const AUDIO_RE = /\.(mp3|wav|ogg|m4a|aac)$/i;
const VIDEO_RE = /\.(mp4|webm|mov)$/i;
const BINARY_RE = /\.(bin|json)$/i;

/**
 * 단일 URL prefetch — 확장자에 따라 Image/Audio/Video element로 다운로드 트리거.
 * 결과 element는 GC되지만 HTTP 응답이 브라우저 캐시에 적재되어 후속 요청은 캐시 적중.
 */
function preloadUrl(url: string): void {
  if (requested.has(url)) return;
  requested.add(url);
  if (AUDIO_RE.test(url)) {
    const a = new Audio();
    a.preload = "auto";
    a.src = url;
    a.load();
  } else if (VIDEO_RE.test(url)) {
    const v = document.createElement("video");
    v.preload = "auto";
    v.src = url;
    v.load();
  } else if (BINARY_RE.test(url)) {
    // TF.js 모델(.json + .bin shard) 같은 임의 바이너리 — fetch로 직접 트리거.
    // Image 태그로 받으면 decode 실패로 일부 브라우저가 응답을 캐시 못 함.
    void fetch(url).catch(() => {});
  } else {
    // 이미지(png/webp/jpg/gif 등) 기본
    const img = new Image();
    img.src = url;
  }
}

/**
 * 지정된 게임의 자산을 백그라운드 다운로드 트리거.
 * 호출은 idempotent — 이미 받은 URL은 스킵.
 */
export function preloadGameAssets(gameType: string): void {
  const urls = PRELOAD_REGISTRY[gameType];
  if (!urls) return;
  for (const url of urls) preloadUrl(url);
}

/**
 * 공통 자산(워프 영상/소리 + 슬롯 아이콘) prefetch — 어떤 게임이 뽑히든 항상 필요.
 * GAME_LOAD 시점에 호출 → 슬롯+포탈 전환 시점엔 캐시 적중. idempotent.
 *
 * 게임별 자산은 preloadGameAssets(gameType)로 별도 호출 — 결정된 게임만 받음 (랜덤이라
 * 모든 게임 prefetch는 낭비).
 */
export function preloadCommonAssets(): void {
  for (const url of COMMON_PRELOAD) preloadUrl(url);
  for (const url of SLOT_ICON_PRELOAD) preloadUrl(url);
}

// 슬롯 아이콘만 별도 트리거 — 룸 진입 시점에 호출하면 GAME_LOAD 시점엔 캐시 적중.
// 첫 게임에서도 새로 추가한 게임 로고가 즉시 표시되게 하기 위함. idempotent.
export function preloadSlotIcons(): void {
  for (const url of SLOT_ICON_PRELOAD) preloadUrl(url);
}
