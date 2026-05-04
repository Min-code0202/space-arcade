/**
 * IN_THE_HEXAGON 게임의 CDN 자산 URL.
 *
 * [왜 CDN으로 옮겼나]
 *   bgm 15트랙 ~90MB가 번들에 들어가면 첫 화면 진입이 매우 느려진다 (사실상 불가능).
 *   CDN 호스팅으로 lazy fetch + 캐시 일관성 + 빌드 사이즈 절감.
 *
 * [버킷 / 배포 경로]
 *   s3://<bucket>/hexa/             → 이미지 14장
 *   s3://<bucket>/hexa/bgm/{phase}/ → bgm 15트랙 (jazz/classical/hiphop/rock/edm × 3)
 *   교체 시 같은 파일명으로 덮어쓰면 캐시 invalidation 필요.
 */

const CDN_BASE = 'https://d2org2i71ujebd.cloudfront.net/hexa';

export const IN_THE_HEXAGON_ASSETS = {
  // 배경 5종 (페이즈별)
  bgJazz:      `${CDN_BASE}/bg_jazz.png`,
  bgClassical: `${CDN_BASE}/bg_classic.png`,
  bgHiphop:    `${CDN_BASE}/bg_hiphop.png`,
  bgRock:      `${CDN_BASE}/bg_rock.png`,
  bgEdm:       `${CDN_BASE}/bg_edm.png`,

  // 플레이어 커서 5종
  cursorJazz:      `${CDN_BASE}/cursor_jazz.png`,
  cursorClassical: `${CDN_BASE}/cursor_classic.png`,
  cursorHiphop:    `${CDN_BASE}/cursor_hiphop.png`,
  cursorRock:      `${CDN_BASE}/cursor_rock.png`,
  cursorEdm:       `${CDN_BASE}/cursor_edm.png`,

  // 메뉴
  menuBg: `${CDN_BASE}/menu_bg-tour.png`,

  // 파티클 — warm (기본 4페이즈) / strobe (EDM)
  particleWarm:   `${CDN_BASE}/particle_warm.png`,
  particleStrobe: `${CDN_BASE}/particle_strobe.png`,

  // 중앙 마스코트 (우주비행사 오리너구리 — 전 페이즈 공통)
  mascot: `${CDN_BASE}/mascot.png`,
} as const;

/**
 * BGM URL 빌더. CDN의 hexa/bgm/{phase}/{file}.mp3 형식.
 * @param phase JAZZ | CLASSICAL | HIPHOP | ROCK | EDM (대소문자 무관)
 * @param file 트랙 파일명 (확장자 제외)
 */
export function bgmUrl(phase: string, file: string): string {
  return `${CDN_BASE}/bgm/${phase.toLowerCase()}/${file}.mp3`;
}
