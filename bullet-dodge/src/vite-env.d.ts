/// <reference types="vite/client" />

/**
 * Vite는 이미지 파일 import를 URL 문자열로 변환해준다.
 *   import url from './foo.png';  // url: string
 * TypeScript가 이 동작을 인식하도록 모듈 선언을 추가.
 *
 * vite/client 레퍼런스로 대부분 커버되지만, 명시적으로 적어두면
 * 에디터 자동완성과 타입 추론이 더 안정적.
 */
declare module '*.png' {
  const src: string;
  export default src;
}

declare module '*.webp' {
  const src: string;
  export default src;
}

declare module '*.svg' {
  const src: string;
  export default src;
}