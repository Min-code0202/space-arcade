import { AUDIO_URLS } from '../cdn';

/**
 * 사운드 자산 레지스트리. URL 출처: ../cdn.ts (CloudFront).
 *
 * 자산 추가/교체 절차:
 * 1. S3 drill/audio/ 경로에 파일 업로드
 * 2. ../cdn.ts AUDIO_URLS에 키 추가
 * 3. 아래 객체에 키 추가
 * 4. AudioManager에 재생 메서드 추가
 */
export const AUDIO_ASSETS = {
  bgm:       AUDIO_URLS.bgm,
  drill1:    AUDIO_URLS.drill1,
  drill2:    AUDIO_URLS.drill2,
  drill3:    AUDIO_URLS.drill3,
  hard:      AUDIO_URLS.hard,
  bedrock:   AUDIO_URLS.bedrock,
  cluster:   AUDIO_URLS.cluster,
  bomb:      AUDIO_URLS.bomb,
  magma:     AUDIO_URLS.magma,
  countdown: AUDIO_URLS.countdown,
  roundEnd:  AUDIO_URLS.roundEnd,
} as const;
