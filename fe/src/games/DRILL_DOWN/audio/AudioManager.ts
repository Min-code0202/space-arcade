import { AUDIO_ASSETS } from './registry';

/**
 * DrillDown 사운드 매니저.
 *
 * [책임]
 * - BGM 루프 + fade out
 * - SFX one-shot (drill/hard/bedrock/cluster/bomb/magma/countdown/round_end)
 * - drill 효과음은 3 variant 라운드 로빈으로 반복감 완화
 *
 * [설계]
 * BulletDodge AudioManager 패턴 그대로. HTMLAudioElement + blob URL preload.
 * CDN 자산이 아직 안 올라와있으면 fetch가 404로 실패 → 무음으로 진행 (graceful).
 */
export class AudioManager {
  private readonly bgm: HTMLAudioElement;
  private readonly drillPool: HTMLAudioElement[];
  private readonly sfx: Record<string, HTMLAudioElement>;
  private drillRotation = 0;
  private muted = false;

  constructor() {
    this.bgm = this.makeAudio(AUDIO_ASSETS.bgm, { loop: true, volume: 0.3 });

    this.drillPool = [
      this.makeAudio(AUDIO_ASSETS.drill1, { volume: 0.55 }),
      this.makeAudio(AUDIO_ASSETS.drill2, { volume: 0.55 }),
      this.makeAudio(AUDIO_ASSETS.drill3, { volume: 0.55 }),
    ];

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

  playBgm(): void {
    if (this.muted) return;
    this.bgm.currentTime = 0;
    this.bgm.play().catch((err) => console.warn('[DrillDown AudioManager] BGM 재생 실패:', err));
  }

  stopBgm(fadeOutMs = 400): void {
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

  /** 일반 블록(DIRT/SAND/ROCK) 파괴. 3 variant 라운드 로빈. */
  playDrill(): void {
    if (this.muted) return;
    const audio = this.drillPool[this.drillRotation % this.drillPool.length];
    this.drillRotation++;
    this.playOneShot(audio);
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
    this.cleanupAudio(this.bgm);
    [...this.drillPool, ...Object.values(this.sfx)].forEach((a) => this.scheduleSfxCleanup(a));
  }

  // ============================================================
  //  Internal
  // ============================================================

  private makeAudio(
    url: string,
    opts: { loop?: boolean; volume?: number } = {},
  ): HTMLAudioElement {
    const a = new Audio();
    a.preload = 'auto';
    if (opts.loop) a.loop = true;
    if (opts.volume !== undefined) a.volume = opts.volume;
    this.preloadAsBlob(url, a);
    return a;
  }

  /**
   * CORS-safe preload — 일부 Chrome 빌드에서 cross-origin streaming 디코드 실패 회피.
   * fetch → ArrayBuffer → Blob URL.
   */
  private async preloadAsBlob(url: string, audio: HTMLAudioElement): Promise<void> {
    try {
      const response = await fetch(url, { mode: 'cors' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = await response.arrayBuffer();
      // .ogg와 .mp3 둘 다 audio/* MIME으로 받게 — 명시적 type 강제는 .ogg 디코드 실패 유발 가능해 생략.
      const blob = new Blob([buffer]);
      audio.src = URL.createObjectURL(blob);
      audio.load();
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
