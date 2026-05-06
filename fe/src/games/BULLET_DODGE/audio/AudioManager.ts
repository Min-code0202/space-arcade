/**
 * 사운드 재생을 담당하는 매니저.
 *
 * [책임]
 * - BGM 재생/정지 (루프, fade out)
 * - SFX 재생 (사망 시 hit + explode)
 * - 음량 일괄 조절
 *
 * [설계]
 * - HTML5 <audio> 기반. Web Audio API보다 단순하고
 *   우리 케이스(BGM 1개 + SFX 2개, 사망 1회)에선 충분.
 * - 게임 로직(core/)은 이 매니저를 모름.
 *   BulletDodge React 컴포넌트가 게임 이벤트 받아서 매니저 호출.
 *
 * [브라우저 정책]
 * Chrome/Safari는 사용자 클릭 전에는 audio 재생 차단.
 * "다시 도전하기" 버튼 클릭 등 사용자 액션 후에 호출되어야 함.
 */
export class AudioManager {
  private readonly bgm: HTMLAudioElement;
  private readonly hit: HTMLAudioElement;
  private readonly explode: HTMLAudioElement;
  private muted = false;

  /**
   * @param bgmUrl Vite import로 받은 BGM URL
   * @param hitUrl Vite import로 받은 hit URL
   * @param explodeUrl Vite import로 받은 explode URL
   */
  constructor(bgmUrl: string, hitUrl: string, explodeUrl: string) {
    // [중요] crossOrigin은 반드시 src 할당 *전*에 설정해야 한다.
    //   `new Audio(url)`은 생성자에서 src 설정 + 즉시 fetch를 시작하므로,
    //   그 후에 crossOrigin을 주면 이미 non-CORS opaque 모드로 로드된 응답이
    //   캐시에 들어가 있고 효과가 없다 (작은 SFX가 NotSupportedError로 디코드 실패).
    //   따라서 빈 Audio() → crossOrigin → preload → src 순으로 설정한다.
    this.bgm = new Audio();
    this.bgm.crossOrigin = 'anonymous';
    this.bgm.loop = true;
    this.bgm.volume = 0.35;
    this.bgm.preload = 'auto';
    this.bgm.src = bgmUrl;

    this.hit = new Audio();
    this.hit.crossOrigin = 'anonymous';
    this.hit.volume = 0.7;
    this.hit.preload = 'auto';
    this.hit.src = hitUrl;

    this.explode = new Audio();
    this.explode.crossOrigin = 'anonymous';
    this.explode.volume = 0.7;
    this.explode.preload = 'auto';
    this.explode.src = explodeUrl;
  }

  /** BGM 재생 시작. 이미 재생 중이면 무시. */
  playBgm(): void {
    if (this.muted) return;
    // 처음부터 재생
    this.bgm.currentTime = 0;
    // play()는 Promise 반환 — 자동재생 차단되면 reject되는데 게임 진행에 영향 X
    this.bgm.play().catch((err) => {
      console.warn('[AudioManager] BGM 재생 실패:', err);
    });
  }

  /**
   * BGM 정지. fade out 효과.
   * 60초 자연 종료, 사망, 재시작 시 모두 호출.
   */
  stopBgm(fadeOutMs: number = 500): void {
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

      if (progress < 1) {
        requestAnimationFrame(fade);
      } else {
        this.bgm.pause();
        this.bgm.volume = startVolume; // 다음 재생 위해 원래 볼륨 복원
      }
    };

    requestAnimationFrame(fade);
  }

  /**
   * 사망 효과음 재생.
   * hit 즉시 + explode 0.08초 뒤 → 영화적 임팩트.
   */
  playDeath(): void {
    if (this.muted) return;
    this.playOneShot(this.hit);
    setTimeout(() => this.playOneShot(this.explode), 80);
  }

  /** 음소거 토글. BGM은 즉시 정지/재생, SFX는 다음 호출부터 적용. */
  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.bgm.pause();
    } else if (!this.bgm.paused === false) {
      // BGM이 일시정지 상태면 재개. 게임 진행 중에 음소거 풀면 다시 들리게.
      this.bgm.play().catch(() => {});
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** 컴포넌트 언마운트 시 호출. 모든 오디오 정리. */
  dispose(): void {
    this.bgm.pause();
    this.bgm.src = '';
    this.hit.pause();
    this.hit.src = '';
    this.explode.pause();
    this.explode.src = '';
  }

  /**
   * 짧은 효과음 재생 헬퍼.
   * currentTime=0으로 리셋해서 빠른 연속 재생 가능.
   */
  private playOneShot(audio: HTMLAudioElement): void {
    audio.currentTime = 0;
    audio.play().catch((err) => {
      console.warn('[AudioManager] SFX 재생 실패:', err);
    });
  }
}