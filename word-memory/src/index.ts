/**
 * @games/word-memory 공개 API
 *
 * Shell은 반드시 이 파일을 통해서만 모듈에 접근한다.
 * 내부 구현(hooks, utils, components)은 export하지 않음으로써 캡슐화 유지.
 *
 * [export 정책]
 *   - WordMemoryGame: Shell이 마운트할 메인 컴포넌트
 *   - 타입들: Shell이 타입 추론/테스트에 필요한 최소한만
 */
export { WordMemoryGame } from './WordMemoryGame';
export type { WordMemoryPayload } from './types';