/**
 * 정적 에셋 import 타입 선언.
 *
 * Vite는 .mp3/.ogg 파일을 import하면 해시 URL을 반환하지만,
 * TypeScript는 이를 알 수 없으므로 모듈 선언이 필요함.
 *
 * Vite의 client.d.ts를 reference하지 않은 이유:
 *   라이브러리 빌드 모드라 client.d.ts가 모든 환경에서 적합하지 않을 수 있음.
 *   필요한 타입만 직접 선언하는 게 안전.
 */

declare module '*.mp3' {
  const src: string;
  export default src;
}

declare module '*.ogg' {
  const src: string;
  export default src;
}

declare module '*.wav' {
  const src: string;
  export default src;
}

declare module '*.png' {
  const src: string;
  export default src;
}

declare module '*.jpg' {
  const src: string;
  export default src;
}