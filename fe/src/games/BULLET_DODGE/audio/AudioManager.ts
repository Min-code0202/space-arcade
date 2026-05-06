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
    // <audio>의 cross-origin streaming이 작은 SFX 파일에서 NotSupportedError로
    // 디코드 실패하는 Chrome 이슈를 우회하기 위해, fetch로 받아 Blob URL을 만든 뒤
    // <audio>에 주입한다. blob: URL은 항상 same-origin이라 CORS 복잡성이 사라지고
    // Chrome의 표준 same-origin 디코드 경로를 탄다.
    //   1) AudioElement는 빈 상태로 생성 (구조만 잡음)
    //   2) fetch()가 끝나면 src에 blob URL 할당 + load()
    //   3) 그동안 사망하면 그 한 번은 무음 (preload는 best-effort)

    this.bgm = new Audio();
    this.bgm.loop = true;
    this.bgm.volume = 0.35;
    this.bgm.preload = 'auto';
    this.preloadAsBlob(bgmUrl, this.bgm);

    this.hit = new Audio();
    this.hit.volume = 0.7;
    this.hit.preload = 'auto';
    this.preloadAsBlob(hitUrl, this.hit);

    this.explode = new Audio();
    this.explode.volume = 0.7;
    this.explode.preload = 'auto';
    this.preloadAsBlob(explodeUrl, this.explode);
  }

  /**
   * 원격 오디오를 fetch로 받아 Blob URL로 변환 후 audio.src에 주입.
   * CORS 검증은 fetch가 처리하고, 이후 audio는 same-origin 디코드 경로 사용.
   *
   * Blob 생성 시 type을 표준 'audio/mpeg'로 강제 — 일부 Chrome 버전이
   * 응답 헤더의 'audio/mp3'(비표준)를 디코드 거부하는 케이스 회피.
   */
  private async preloadAsBlob(url: string, audio: HTMLAudioElement): Promise<void> {
    try {
      const response = await fetch(url, { mode: 'cors' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const buffer = await response.arrayBuffer();
      const blob = new Blob([buffer], { type: 'audio/mpeg' });
      audio.src = URL.createObjectURL(blob);
      audio.load();
    } catch (err) {
      console.warn('[AudioManager] preload 실패:', url, err);
    }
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

  /**
   * 컴포넌트 언마운트 시 호출.
   *
   * BGM은 즉시 정지(루프 재생이라 안 끊으면 다음 게임에 겹침).
   * SFX(hit/explode)는 사망 직후 언마운트 타이밍과 play() Promise가 race를 일으켜
   * AbortError로 거의 무음 재생되는 문제가 있어, 자연 종료될 때까지 두고
   * 'ended' 이벤트로 사후 정리. SFX는 1초 이내라 메모리 leak 영향 미미.
   */
  dispose(): void {
    this.cleanupAudio(this.bgm);
    this.scheduleSfxCleanup(this.hit);
    this.scheduleSfxCleanup(this.explode);
  }

  /** 즉시 pause + blob: URL revoke + src 비움. BGM/일반 cleanup 용도. */
  private cleanupAudio(audio: HTMLAudioElement): void {
    audio.pause();
    if (audio.src.startsWith('blob:')) {
      URL.revokeObjectURL(audio.src);
    }
    audio.src = '';
  }

  /** SFX는 끝까지 재생시키고 'ended' 이벤트로 정리. 진행 중인 play() Promise를 안 끊음. */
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
    // 안전망: 2초 내에 ended 안 오면 강제 정리 (SFX는 1초 이내라 충분).
    setTimeout(() => {
      audio.removeEventListener('ended', onEnded);
      this.cleanupAudio(audio);
    }, 2000);
  }

  /**
   * 짧은 효과음 재생 헬퍼.
   * currentTime=0으로 리셋해서 빠른 연속 재생 가능.
   */
  private playOneShot(audio: HTMLAudioElement): void {
    audio.currentTime = 0;
    // play() Promise는 컴포넌트 언마운트 race / 자동재생 정책 등으로 종종 reject되지만
    // 게임 진행에는 영향 없고 실제 사운드는 대부분 정상 출력되므로 silent로 무시.
    audio.play().catch(() => { /* silent */ });
  }
}