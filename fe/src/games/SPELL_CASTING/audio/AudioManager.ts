import { AUDIO_URLS } from '../cdn';
import type { RuneKey } from '../core/types';

/**
 * SPELL_CASTING 오디오 매니저.
 *
 * [구조]
 *   모든 사운드 HTMLAudioElement 사용. CDN(CloudFront)이 CORS 헤더를
 *   안 보내서 Web Audio API의 fetch+decodeAudioData가 차단되는 문제 회피.
 *
 *   - BGM: 단일 인스턴스, loop 재생
 *   - bell: 풀링된 인스턴스(POOL_SIZE) 라운드로빈 — 빠른 연속 입력 시 잘림 방지
 *   - wrong: 단일 인스턴스, currentTime 리셋으로 빠른 재발화
 *
 * [음정 변환]
 *   bell만 룬·시퀀스완성에 따라 playbackRate 변경 → 음정+길이 함께 변함.
 *   bell이 ~0.5초로 짧아서 길이 변화는 ±0.1초 미만이라 청각상 거의 무시할 수준.
 *   playbackRate = 2^(cents/1200) — Web Audio detune 의 cents 정의와 동일.
 *
 * [룬별 음정] cents 단위, 100 cents = 1 semitone
 *   C 메이저 7th 아르페지오 (C-E-G-B-C') — 음 차이가 또렷이 들리도록 넓게.
 *   D 불 →    0 cents (C — 기본음)
 *   F 물 → +400       (E — 장3도)
 *   J 바람→ +700       (G — 완전5도)
 *   K 땅 → +1100      (B — 장7도)
 *   sequence-completed → +1900 (G in next octave — 옥타브+5도, "ta-da")
 */

const RUNE_PITCH_CENTS: Record<RuneKey, number> = {
  D: 0,
  F: 400,
  J: 700,
  K: 1100,
};

const SEQUENCE_COMPLETE_CENTS = 1900; // 옥타브 + 5도

const BELL_POOL_SIZE = 6;
const BELL_VOLUME = 0.5;
const SEQUENCE_COMPLETE_VOLUME = 0.7;
const WRONG_VOLUME = 0.6;
const BGM_VOLUME = 0.15;

function centsToPlaybackRate(cents: number): number {
  return Math.pow(2, cents / 1200);
}

export class AudioManager {
  private readonly bgm: HTMLAudioElement;
  private readonly wrong: HTMLAudioElement;
  private readonly bellPool: HTMLAudioElement[];
  private bellCursor = 0;
  private muted = false;

  constructor() {
    this.bgm = new Audio(AUDIO_URLS.bgm);
    this.bgm.loop = true;
    this.bgm.volume = BGM_VOLUME;
    this.bgm.preload = 'auto';

    this.wrong = new Audio(AUDIO_URLS.wrong);
    this.wrong.volume = WRONG_VOLUME;
    this.wrong.preload = 'auto';

    this.bellPool = Array.from({ length: BELL_POOL_SIZE }, () => {
      const a = new Audio(AUDIO_URLS.bell);
      a.preload = 'auto';
      // preservesPitch 기본값 true → 브라우저가 playbackRate 바꿔도 음정을 유지함(time-stretch).
      // 우리는 진짜 음정 변환을 원하므로 false로 명시. (Safari는 webkitPreservesPitch도 함께)
      a.preservesPitch = false;
      // 일부 구버전 Safari/Chrome 호환성 — 옵셔널 chaining 수동
      const aWithVendor = a as HTMLAudioElement & {
        mozPreservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      aWithVendor.mozPreservesPitch = false;
      aWithVendor.webkitPreservesPitch = false;
      return a;
    });
  }

  /** PLAYING phase 진입 시 호출. 이미 재생 중이면 무시. */
  playBgm(): void {
    if (this.muted) return;
    this.bgm.currentTime = 0;
    this.bgm.play().catch((err) => {
      console.warn('[AudioManager] BGM 재생 실패:', err);
    });
  }

  /** 라운드 종료/언마운트 시 호출. 페이드아웃. */
  stopBgm(fadeOutMs = 500): void {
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
        this.bgm.volume = startVolume;
      }
    };
    requestAnimationFrame(fade);
  }

  /** 룬 정답 입력 — 룬별 음정으로 벨 재생. */
  playRuneCorrect(rune: RuneKey): void {
    if (this.muted) return;
    this.playBell(RUNE_PITCH_CENTS[rune], BELL_VOLUME);
  }

  /** 시퀀스 완성 — 1 옥타브 위 벨로 명확히 다른 톤. */
  playSequenceCompleted(): void {
    if (this.muted) return;
    this.playBell(SEQUENCE_COMPLETE_CENTS, SEQUENCE_COMPLETE_VOLUME);
  }

  /** 미스 입력 — wrong 사운드 (음정 변환 없음). */
  playWrong(): void {
    if (this.muted) return;
    this.wrong.currentTime = 0;
    this.wrong.play().catch((err) => {
      console.warn('[AudioManager] wrong 재생 실패:', err);
    });
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.bgm.pause();
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** 컴포넌트 unmount 시 호출. */
  dispose(): void {
    this.bgm.pause();
    this.bgm.src = '';
    this.wrong.pause();
    this.wrong.src = '';
    this.bellPool.forEach((a) => {
      a.pause();
      a.src = '';
    });
  }

  /**
   * 풀에서 다음 인스턴스를 꺼내 재생. 라운드로빈으로 빠른 연속 입력 시 잘림 방지.
   * preservesPitch=false 인 인스턴스라 playbackRate 변경 시 음정도 같이 변함.
   */
  private playBell(cents: number, volume: number): void {
    const a = this.bellPool[this.bellCursor];
    this.bellCursor = (this.bellCursor + 1) % this.bellPool.length;
    a.currentTime = 0;
    a.volume = volume;
    a.playbackRate = centsToPlaybackRate(cents);
    // 풀 인스턴스가 재사용되어 preservesPitch가 어딘가에서 reset 됐을 가능성 차단.
    a.preservesPitch = false;
    a.play().catch((err) => {
      console.warn('[AudioManager] bell 재생 실패:', err);
    });
  }
}
