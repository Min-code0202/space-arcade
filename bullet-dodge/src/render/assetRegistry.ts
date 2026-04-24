import playerUrl from './assets/player.png';
import bulletUrl from './assets/bullet.png';

/**
 * 게임에서 사용하는 이미지 에셋의 중앙 레지스트리.
 *
 * 새 에셋을 추가할 때:
 * 1. src/render/assets/ 에 파일 복사
 * 2. 위에 import 추가
 * 3. GAME_ASSETS 객체에 엔트리 추가
 *
 * 에셋을 교체할 때:
 * - assets/ 폴더의 파일만 교체. 이 레지스트리 수정 불필요.
 * - 이게 "파일명은 역할명으로"라는 설계 이유.
 */
export const GAME_ASSETS = {
  player: playerUrl,
  bullet: bulletUrl,
} as const;

/** 레지스트리의 키 타입. AssetLoader<GameAssetKey>로 타입 안전하게 사용. */
export type GameAssetKey = keyof typeof GAME_ASSETS;