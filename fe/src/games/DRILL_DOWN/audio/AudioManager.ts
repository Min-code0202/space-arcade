import { AUDIO_ASSETS } from './registry';

/**
 * DrillDown 사운드 매니저.
 *
 * [책임]
 * - BGM 루프 + fade out
 * - SFX one-shot (hard/bedrock/cluster/bomb/magma/countdown/round_end)
 * - 일반 블록(DIRT/ROCK) 파괴음은 Web Audio API로 합성된 thud — drill_*.ogg가
 *   "벨소리"처럼 들려서 의도된 둔탁한 굴착감을 위해 합성으로 대체.
 *
 * [BGM 재생 race 해결]
 *  bgm.mp3는 ~7MB라 preloadAsBlob가 늦게 완료될 수 있음. 그 사이 phase가 PLAYING으로
 *  바뀌어 playBgm()을 호출하면 audio.src가 비어있어 silent fail. 그래서:
 *   - playBgm()은 wantBgm=true만 표시. 준비됐으면 즉시 play().
 *   - preloadAsBlob 완료 시 wantBgm이면 그제서야 play().
 */
export class AudioManager {
  private readonly bgm: HTMLAudioElement;
  private readonly sfx: Record<string, HTMLAudioElement>;
  private muted = false;

  /** BGM race state. */
  private bgmReady = false;
  private wantBgm = false;

  /** Web Audio API context — drill 합성음 + autoplay unlock. */
  private audioCtx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  constructor() {
    this.bgm = this.makeAudio(AUDIO_ASSETS.bgm, { loop: true, volume: 0.32, isBgm: true });

    this.sfx = {
      hard:      this.makeAudio(AUDIO_ASSETS.hard,      { volume: 0.6 }),
      bedrock:   this.makeAudio(AUDIO_ASSETS.bedrock,   { volume: 0.6 }),
      cluster:   this.makeAudio(AUDIO_ASSETS.cluster,   { volume: 0.6 }),
      bomb:      this.makeAudio(AUDIO_ASSETS.bomb,      { volume: 0.7 }),
      magma:     this.makeAudio(AUDIO_ASSETS.magma,     { volume: 0.6 }),
      countdown: this.makeAudio(AUDIO_ASSETS.countdown, { volume: 0.5 }),
      roundEnd:  this.makeAudio(AUDIO_ASSETS.roundEnd,  { volume: 0.65 }),
    };
  }

  // ============================================================
  //  Public API
  // ============================================================

  /**
   * BGM 재생 요청.
   *  - 이미 재생 중이면 no-op.
   *  - 아직 로드 중이면 wantBgm 플래그만 세팅 → 로드 완료 시 자동 재생.
   *  - 로드돼 있으면 즉시 play().
   */
  playBgm(): void {
    if (this.muted) return;
    this.wantBgm = true;
    if (!this.bgm.paused) return;
    if (!this.bgmReady) return; // preload 완료 시 자동 재생됨
    this.tryStartBgm();
  }

  stopBgm(fadeOutMs = 400): void {
    this.wantBgm = false;
    if (this.bgm.paused) return;
    if (fadeOutMs <= 0) {
      this.bgm.pause();
      return;
    }
    const startVolume = this.bgm.volume;
    const startTime = performance.now();
    const fade = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / fadeOutMs, 1);
      this.bgm.volume = startVolume * (1 - progress);
      if (progress < 1) requestAnimationFrame(fade);
      else {
        this.bgm.pause();
        this.bgm.volume = startVolume;
      }
    };
    requestAnimationFrame(fade);
  }

  /**
   * 사용자 첫 키 입력 등 gesture로 호출 — autoplay 잠금 해제.
   *  - AudioContext가 suspended면 resume.
   *  - BGM 준비됐으면 곧바로 play 시도(autoplay 차단으로 이전 시도가 실패했을 수 있음).
   */
  unlockOnUserGesture(): void {
    const ctx = this.ensureAudioCtx();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => { /* silent */ });
    }
    if (this.wantBgm && !this.muted && this.bgm.paused && this.bgmReady) {
      this.tryStartBgm();
    }
  }

  /**
   * 일반 블록(DIRT/ROCK) 파괴 — Web Audio API 합성 thud.
   * 짧은 noise burst + 저주파 sine pulse = 둔탁한 굴착감.
   * 매 호출마다 미세 randomization으로 반복감 완화.
   */
  playDrill(): void {
    if (this.muted) return;
    const ctx = this.ensureAudioCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime;

    // 1) 짧은 noise burst — 파편 깨짐 질감.
    const noiseBuf = this.getNoiseBuffer(ctx);
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.value = 1400 + Math.random() * 400;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.18, t0);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.08);
    noiseSrc.connect(noiseFilter).connect(noiseGain).connect(ctx.destination);
    noiseSrc.start(t0);
    noiseSrc.stop(t0 + 0.09);

    // 2) 저주파 sine pulse — 임팩트의 둔탁한 thud.
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const startFreq = 75 + Math.random() * 35;
    osc.frequency.setValueAtTime(startFreq, t0);
    osc.frequency.exponentialRampToValueAtTime(38, t0 + 0.11);
    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.32, t0);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.13);
    osc.connect(oscGain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.14);
  }

  playHard():      void { this.playSfx('hard'); }
  playBedrock():   void { this.playSfx('bedrock'); }
  playCluster():   void { this.playSfx('cluster'); }
  playBomb():      void { this.playSfx('bomb'); }
  playMagma():     void { this.playSfx('magma'); }
  playCountdown(): void { this.playSfx('countdown'); }
  playRoundEnd():  void { this.playSfx('roundEnd'); }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.bgm.pause();
  }

  isMuted(): boolean { return this.muted; }

  /** 컴포넌트 언마운트 시. BGM 즉시 정지 + 모든 element src 해제. */
  dispose(): void {
    this.wantBgm = false;
    this.cleanupAudio(this.bgm);
    Object.values(this.sfx).forEach((a) => this.scheduleSfxCleanup(a));
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => { /* silent */ });
      this.audioCtx = null;
    }
  }

  // ============================================================
  //  Internal
  // ============================================================

  private tryStartBgm(): void {
    this.bgm.play().catch((err) => {
      console.warn('[DrillDown AudioManager] BGM 재생 실패:', err);
    });
  }

  private ensureAudioCtx(): AudioContext | null {
    if (this.audioCtx) return this.audioCtx;
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.audioCtx = new Ctor();
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const len = Math.floor(ctx.sampleRate * 0.12);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
    return buffer;
  }

  private makeAudio(
    url: string,
    opts: { loop?: boolean; volume?: number; isBgm?: boolean } = {},
  ): HTMLAudioElement {
    const a = new Audio();
    a.preload = 'auto';
    if (opts.loop) a.loop = true;
    if (opts.volume !== undefined) a.volume = opts.volume;
    this.preloadAsBlob(url, a, opts.isBgm === true);
    return a;
  }

  /**
   * CORS-safe preload — 일부 Chrome 빌드에서 cross-origin streaming 디코드 실패 회피.
   * fetch → ArrayBuffer → Blob URL.
   * BGM은 완료 시점에 wantBgm 체크 → race로 인한 BGM 미재생 방지.
   */
  private async preloadAsBlob(url: string, audio: HTMLAudioElement, isBgm: boolean): Promise<void> {
    try {
      const response = await fetch(url, { mode: 'cors' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = await response.arrayBuffer();
      const blob = new Blob([buffer]);
      audio.src = URL.createObjectURL(blob);
      audio.load();
      if (isBgm) {
        this.bgmReady = true;
        if (this.wantBgm && !this.muted) this.tryStartBgm();
      }
    } catch (err) {
      // CDN 자산 없거나 네트워크 실패 — 무음으로 진행.
      console.warn('[DrillDown AudioManager] preload 실패:', url, err);
    }
  }

  private playSfx(key: string): void {
    if (this.muted) return;
    const audio = this.sfx[key];
    if (!audio) return;
    this.playOneShot(audio);
  }

  private playOneShot(audio: HTMLAudioElement): void {
    audio.currentTime = 0;
    audio.play().catch(() => { /* silent — autoplay 차단 등 */ });
  }

  private cleanupAudio(audio: HTMLAudioElement): void {
    audio.pause();
    if (audio.src.startsWith('blob:')) URL.revokeObjectURL(audio.src);
    audio.src = '';
  }

  private scheduleSfxCleanup(audio: HTMLAudioElement): void {
    if (audio.paused || audio.ended) {
      this.cleanupAudio(audio);
      return;
    }
    const onEnded = () => {
      audio.removeEventListener('ended', onEnded);
      this.cleanupAudio(audio);
    };
    audio.addEventListener('ended', onEnded);
    setTimeout(() => {
      audio.removeEventListener('ended', onEnded);
      this.cleanupAudio(audio);
    }, 2000);
  }
}
