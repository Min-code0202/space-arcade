import bgmUrl from './assets/bgm.mp3';
import hitUrl from './assets/hit.wav';
import explodeUrl from './assets/explode.wav';

/**
 * 사운드 에셋 레지스트리.
 *
 * 새 사운드 추가 시:
 * 1. assets/ 폴더에 파일 추가
 * 2. 위에 import 추가
 * 3. 아래 객체에 엔트리 추가
 * 4. AudioManager에 재생 메서드 추가
 *
 * 음원 교체 시:
 * - assets/ 파일만 같은 이름으로 교체. 코드 수정 불필요.
 */
export const AUDIO_ASSETS = {
  bgm: bgmUrl,
  hit: hitUrl,
  explode: explodeUrl,
} as const;