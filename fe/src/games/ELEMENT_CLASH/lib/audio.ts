// 원소팡 (ELEMENT_CLASH) 사운드 모듈.
//   - BGM: 자체 정적 호스팅 mp3 (fe/public/games/ELEMENT_CLASH/audio/bgm.mp3).
//          Mixkit "Games Worldbeat" — 발랄/경쾌.
//   - SFX: Mixkit 무료 CDN(active_storage/sfx 경로는 외부 fetch 허용).
// HTML <audio> element 기반 — Web Audio API 대신. CORS 안 와있어도 재생 가능.
// 같은 SFX를 빠르게 여러 번 재생할 수 있도록 cloneNode 사용.

import { BGM_URL } from "../assets";

const SFX_URLS = {
  // "Bubble pop" 톤 — 매치 시 짧은 팡 효과.
  match: "https://assets.mixkit.co/active_storage/sfx/2003/2003-preview.mp3",
  // 반짝/마법 사운드 — 콤보 시.
  combo: "https://assets.mixkit.co/active_storage/sfx/270/270-preview.mp3",
  // 짧은 hit/error 톤 — 잘못된 스왑 흔들기 시.
  error: "https://assets.mixkit.co/active_storage/sfx/2017/2017-preview.mp3",
} as const;

type SfxName = keyof typeof SFX_URLS;

const SFX_VOLUME = 0.5;
const BGM_VOLUME = 0.25;

const sfxCache: Partial<Record<SfxName, HTMLAudioElement>> = {};
let bgmEl: HTMLAudioElement | null = null;
let muted = false;

function getSfx(name: SfxName): HTMLAudioElement {
  let cached = sfxCache[name];
  if (!cached) {
    cached = new Audio(SFX_URLS[name]);
    cached.preload = "auto";
    cached.volume = SFX_VOLUME;
    sfxCache[name] = cached;
  }
  return cached;
}

/**
 * 효과음 재생. 같은 SFX가 짧은 간격으로 여러 번 호출되면 cloneNode로 동시 재생.
 * play() Promise 거부(자동재생 정책 등)는 무시 — 게임 진행 막지 않도록.
 */
export function playSfx(name: SfxName): void {
  if (muted) return;
  const base = getSfx(name);
  const clone = base.cloneNode(true) as HTMLAudioElement;
  clone.volume = base.volume;
  void clone.play().catch(() => {});
}

/**
 * BGM 시작 (loop). 멱등 — 이미 재생 중이면 무시.
 * 첫 호출 시 audio element 생성 + autoplay 정책에 따라 사용자 인터랙션 후에만 동작.
 */
export function startBgm(): void {
  if (!bgmEl) {
    bgmEl = new Audio(BGM_URL);
    bgmEl.loop = true;
    bgmEl.volume = BGM_VOLUME;
    bgmEl.preload = "auto";
  }
  bgmEl.muted = muted;
  void bgmEl.play().catch(() => {
    // 자동재생 차단된 경우 — 첫 사용자 클릭 시 다시 시도 가능. 일단 무시.
  });
}

/** BGM 정지 + 위치 reset. */
export function stopBgm(): void {
  if (!bgmEl) return;
  bgmEl.pause();
  bgmEl.currentTime = 0;
}

export function setMuted(m: boolean): void {
  muted = m;
  if (bgmEl) bgmEl.muted = m;
}

export function isMuted(): boolean {
  return muted;
}
