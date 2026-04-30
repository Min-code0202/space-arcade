// DASH BGM 플레이어 — 단일 트랙 loop + fade in/out.
// HEX의 AudioManager를 1트랙 단순화한 버전. 페이즈별 크로스페이드 없이 게임 전체 1곡.
//
// 트랙: sonican_wizard_rider.mp3 (Sonican - "Wizard Rider, Enchanted Fantasy Orchestral").
// 판타지 RPG + 오리너구리 우주비행 컨셉에 매칭. 라이선스: Sonican (Pixabay 무료/Royalty-Free).
// Vite ?url import 패턴 — DASH 게임 폴더 안에서 자기 에셋만 관리.
import bgmUrl from '../assets/sonican_wizard_rider.mp3?url'

const TRACK_SRC = bgmUrl
const FADE_MS   = 400;
const VOLUME    = 0.42;

export class BgmPlayer {
  constructor() {
    this.el = null;
    this.muted = localStorage.getItem('dash-dash:muted') === 'true';
    this._fadeTimer = null;
    this._started = false;
  }

  /** GameEngine.start() 직후 호출 — 첫 user gesture(키 입력) 후에 실제 play. */
  start() {
    if (this._started) return;
    this._started = true;

    const el = new Audio(TRACK_SRC);
    el.loop = true;
    el.preload = 'auto';
    el.volume = 0;
    this.el = el;

    const playPromise = el.play();
    if (playPromise && playPromise.catch) {
      // autoplay 정책에 막히면 SFX unlock 시 다시 시도
      playPromise.catch(() => {/* 첫 키 입력 후 ensurePlaying() 재시도 */});
    }
    if (!this.muted) this._fadeTo(VOLUME);
  }

  /** SoundManager.unlock() 직후 호출 권장 — autoplay 차단됐던 경우 다시 play 시도. */
  ensurePlaying() {
    if (!this.el || this.muted) return;
    if (this.el.paused) {
      this.el.play().catch(() => undefined);
      this._fadeTo(VOLUME);
    }
  }

  /** 게임 종료/언마운트 시. */
  stop() {
    if (!this.el) return;
    this._fadeTo(0, () => {
      if (!this.el) return;
      this.el.pause();
      this.el.currentTime = 0;
      this.el = null;
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.el) this._fadeTo(this.muted ? 0 : VOLUME);
    return this.muted;
  }

  _fadeTo(target, onDone) {
    if (!this.el) { onDone?.(); return; }
    if (this._fadeTimer) clearInterval(this._fadeTimer);
    const start = this.el.volume;
    const diff = target - start;
    if (Math.abs(diff) < 0.005) {
      this.el.volume = target;
      onDone?.();
      return;
    }
    const steps = 12;
    let step = 0;
    this._fadeTimer = setInterval(() => {
      step += 1;
      const t = step / steps;
      if (this.el) this.el.volume = Math.max(0, Math.min(1, start + diff * t));
      if (step >= steps) {
        clearInterval(this._fadeTimer);
        this._fadeTimer = null;
        onDone?.();
      }
    }, FADE_MS / steps);
  }
}
