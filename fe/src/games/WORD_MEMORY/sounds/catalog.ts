/**
 * 단어 외우기 게임 사운드 카탈로그.
 *
 * [한 곳에서 관리하는 이유]
 *   사운드 추가/교체 시 이 파일만 수정. 볼륨/풀링 정책도 명세에 함께.
 *
 * [자산 호스팅]
 *   mp3는 모두 CloudFront(s3://space-arcade-assets/word/)에 업로드되어 있고
 *   ./assets/cdn.ts의 SOUND_URLS로 URL이 관리된다.
 *   번들 base64 인라인을 피해 첫 화면 로딩 속도 확보.
 *
 * [볼륨 차등 근거]
 *   - bgm은 "계속 깔리는 것"이라 가장 작게 (효과음을 묻으면 안 됨)
 *   - rockbroke는 1회 임팩트라 가장 크게
 *   - paper는 비석 직후라 비석에 묻히지 않을 만큼
 *   - wrong은 60초간 여러 번 들릴 수 있어 correct보다 살짝 작게 (귀 피로 방지)
 */

import { SOUND_URLS } from '../assets/cdn';

export type SoundKey =
  | 'bgm'
  | 'correct'
  | 'wrong'
  | 'rockbroke'
  | 'paper';

export interface SoundDefinition {
  /** Vite가 번들링한 해시 URL */
  src: string;
  /** 0.0 ~ 1.0. 카탈로그 기본값 */
  volume: number;
  /** 루프 재생 여부. BGM만 true */
  loop?: boolean;
  /**
   * 풀 사이즈. 같은 사운드를 빠르게 연속 재생할 수 있는 최대 동시 재생 수.
   * 1이면 풀링 없이 단일 인스턴스 사용.
   * 정답/오답처럼 짧고 빠른 효과음만 풀링.
   */
  poolSize?: number;
  /**
   * 재생 시작 오프셋(초). mp3 앞쪽에 leading silence가 있을 때 그만큼 건너뛰고 재생.
   * play()마다 audio.currentTime = startAtSec으로 설정.
   */
  startAtSec?: number;
}

export const SOUND_CATALOG: Record<SoundKey, SoundDefinition> = {
  bgm: {
    src: SOUND_URLS.bgm,
    volume: 0.3,
    loop: true,
  },
  rockbroke: {
    src: SOUND_URLS.rockbroke,
    volume: 0.8,
    // 원본 mp3 앞쪽 ~0.3초 무음 구간 스킵
    startAtSec: 0.3,
  },
  paper: {
    src: SOUND_URLS.paper,
    volume: 0.7,
    // paper도 동일 환경에서 export됐을 가능성 — 일단 0.3 시작, 안 맞으면 조정
    startAtSec: 0.3,
  },
  correct: {
    src: SOUND_URLS.correct,
    volume: 0.6,
    poolSize: 4, // 빠르게 연속 정답 시 4개까지 동시 재생
  },
  wrong: {
    src: SOUND_URLS.wrong,
    volume: 0.5,
    poolSize: 2,
  },
};