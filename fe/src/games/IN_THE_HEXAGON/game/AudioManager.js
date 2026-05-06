// HEX BGM 재생 매니저 — 시드로 선택된 5트랙을 페이즈 전환에 맞춰 크로스페이드.
// HTMLAudioElement 기반 (간결, MP3 디코딩 자동, 모바일 호환).
// 음악 정밀 동기: getPhaseAudioElapsedSec() — 현 페이즈 BGM의 실제 재생 경과(초).
//   GameEngine이 wall spawn check 시 이 값을 사용해 audio decode 지연/드리프트를 보정.

import { bgmSrc } from './bgmManifest.js';

const FADE_MS = 250;

export class AudioManager {
  constructor(selectedBgms) {
    this.selected = selectedBgms;
    this.elements = {};   // phase -> HTMLAudioElement
    this.current  = null; // active phase name
    this.muted    = false;
    this.volume   = 0.55;
    // 각 element별 진행 중 fade interval 추적 — 단일 _fadeTimer로 두면 다른 element fade가 덮여
    // clearInterval이 가짜 동작하고 BGM이 unmount 후에도 흐르는 leak.
    this._fadeTimers = new Map(); // HTMLAudioElement -> intervalId
    // 음악 시계 — playPhase 시 seek된 currentTime을 anchor로 잡고
    // 이후 (audio.currentTime - anchor)을 페이즈 음악 경과로 사용.
    this._phaseAudioAnchor = null; // { phase, audioOffset }
  }

  /** init 직후 한 번 호출 — 5개 audio 엘리먼트 생성 + preload */
  preload() {
    for (const phase of Object.keys(this.selected)) {
      const track = this.selected[phase];
      const el = new Audio(bgmSrc(phase, track.file));
      el.loop      = true;            // 12s 페이즈 안에서 안 끝나는 트랙도 있어 안전 루프
      el.preload   = 'auto';
      el.volume    = 0;
      el.crossOrigin = 'anonymous';
      this.elements[phase] = el;
    }
  }

  /** 페이즈 전환 시 호출 — 이전 트랙 페이드아웃 + 새 트랙 페이드인 (하이라이트 구간부터) */
  playPhase(phase) {
    const next = this.elements[phase];
    if (!next) return;
    if (this.current === phase) return;

    const prev = this.current ? this.elements[this.current] : null;
    this.current = phase;

    // 하이라이트 offset으로 seek — 인트로 회피, 코러스/드롭부터 12s 노출.
    // duration 미로드 상태(메타데이터 안 옴)면 0으로 폴백.
    const highlight = this.selected[phase]?.highlight ?? 0;
    const safeOffset = (Number.isFinite(next.duration) && next.duration > highlight + 0.5)
      ? highlight
      : 0;
    try {
      next.currentTime = safeOffset;
    } catch {
      next.currentTime = 0;
    }
    // 음악 시계 anchor 갱신 — seek된 시점을 "페이즈 음악 0초"로 간주
    this._phaseAudioAnchor = { phase, audioOffset: next.currentTime };
    const playPromise = next.play();
    if (playPromise && playPromise.catch) {
      playPromise.catch(() => {/* autoplay 정책 — user gesture 전에는 무시 */});
    }
    this._fadeTo(next, this.muted ? 0 : this.volume);
    if (prev && prev !== next) this._fadeTo(prev, 0, () => prev.pause());
  }

  /**
   * 현 페이즈 음악의 실제 재생 경과 (초). GameEngine이 wall spawn 동기에 사용.
   * @returns {number|null} 음악 안 재생 중이면 null (게임 시계 fallback)
   */
  getPhaseAudioElapsedSec() {
    if (!this.current || !this._phaseAudioAnchor) return null;
    if (this._phaseAudioAnchor.phase !== this.current) return null;
    const el = this.elements[this.current];
    if (!el || el.paused || !Number.isFinite(el.currentTime)) return null;
    return Math.max(0, el.currentTime - this._phaseAudioAnchor.audioOffset);
  }

  /** 게임 종료 / 컴포넌트 언마운트 시 호출 — 모든 element 정리 + 메모리 해제 */
  stop() {
    for (const el of Object.values(this.elements)) {
      this._fadeTo(el, 0, () => {
        el.pause();
        el.currentTime = 0;
        el.src = '';   // 디코드된 PCM 메모리 해제 (5트랙 × MB 단위 → 다중 게임 누수 방지)
        try { el.load(); } catch { /* noop */ }
      });
    }
    this.current = null;
    this._phaseAudioAnchor = null;
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.current && !this.muted) {
      this.elements[this.current].volume = this.volume;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.current) {
      this.elements[this.current].volume = this.muted ? 0 : this.volume;
    }
    return this.muted;
  }

  // ── 내부 ──
  // element별 fade 추적 — 같은 element의 새 fade 시작 시 이전 것만 cancel.
  _fadeTo(el, target, onDone) {
    const prevId = this._fadeTimers.get(el);
    if (prevId) clearInterval(prevId);
    const start = el.volume;
    const diff = target - start;
    if (Math.abs(diff) < 0.005) {
      el.volume = target;
      this._fadeTimers.delete(el);
      onDone?.();
      return;
    }
    const steps = 12;
    let step = 0;
    const id = setInterval(() => {
      step += 1;
      const t = step / steps;
      el.volume = Math.max(0, Math.min(1, start + diff * t));
      if (step >= steps) {
        clearInterval(id);
        this._fadeTimers.delete(el);
        onDone?.();
      }
    }, FADE_MS / steps);
    this._fadeTimers.set(el, id);
  }
}
