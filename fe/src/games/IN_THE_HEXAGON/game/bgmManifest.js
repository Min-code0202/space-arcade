// 페이즈별 BGM 트랙 manifest — 시드 기반 선택용.
// 각 트랙은 동일 페이즈 내에서 1:1 교체 가능 (BPM 다르면 wall spawn 비트 정렬도 그에 맞춰 동적 조정).
//
// `highlight` 필드: 트랙 내 12초 하이라이트 구간 시작 초 (RMS 에너지 분석으로 자동 산출).
//   재생 시 el.currentTime = highlight 로 seek해 인트로/아웃트로 회피 + 코러스/드롭 노출.
//   재산출은 `scripts/analyze_bgm_highlights.py` 실행.
//
// 라이선스 요약:
//   Shane Ivers (silvermansound.com) — CC-BY 4.0  [swing_has_swung, speakeasy, strollin_cat]
//   Kevin MacLeod (incompetech.com)  — CC-BY 4.0  [sugar_plum, sinfonia_5, divertimento_k131]
//   Ketsa (Ketsa.uk)                  — CC-BY 4.0  [real_joint, devolution, bap_boom]
//   Lemon Knife                        — CC-BY 4.0  [glide, ship_of_theseus, space_gambler]
//   1000 Handz (1000Handz.com)         — CC-BY 4.0  [handz_strobe, handz_in_search_of_sunrise, handz_faxing_berlin]
//
// 경로: src/games/IN_THE_HEXAGON/assets/bgm/{phase}/{file}.mp3
//   Vite import.meta.glob로 일괄 import → 빌드 시 hash URL 생성, 트랙 추가/삭제 자동 수집.

// 모든 mp3 한 번에 import — 키는 절대경로 형태, 값은 빌드된 URL string
const BGM_MODULES = import.meta.glob('../assets/bgm/**/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const BGM_MANIFEST = {
  // 1930s-40s 빅밴드 스윙 — Shane Ivers (silvermansound.com)
  // BPM은 felt-pulse 기준 (silvermansound 표기 195/205는 double-time eighth-note)
  JAZZ: [
    { file: 'swing_has_swung', bpm: 97,  key: 'C minor',  highlight: 116.0, artist: 'Shane Ivers' },  // big band 1930s-40s · Camelot 5A
    { file: 'speakeasy',       bpm: 103, key: 'C# major', highlight:  66.0, artist: 'Shane Ivers' },  // 1920s prohibition wah-wah
    { file: 'strollin_cat',    bpm: 73,  key: 'C major',  highlight: 116.0, artist: 'Shane Ivers' },  // swing + early rock · Camelot 8B
  ],
  CLASSICAL: [
    { file: 'sugar_plum',        bpm: 109, key: 'E minor',   highlight: 60.0, artist: 'Kevin MacLeod (Tchaikovsky)' },
    { file: 'sinfonia_5',        bpm: 108, key: 'B♭ major',  highlight: 92.0, artist: 'Kevin MacLeod (Beethoven)' },
    { file: 'divertimento_k131', bpm: 136, key: 'E major',   highlight: 92.0, artist: 'Kevin MacLeod (Mozart)' },
  ],
  HIPHOP: [
    { file: 'real_joint', bpm: 94, key: 'A minor',  highlight: 116.0, artist: 'Ketsa' },
    { file: 'devolution', bpm: 94, key: 'D minor',  highlight:  97.0, artist: 'Ketsa' },
    { file: 'bap_boom',   bpm: 90, key: 'A♭ minor', highlight: 112.0, artist: 'Ketsa' },
  ],
  ROCK: [
    { file: 'glide',           bpm: 82,  key: 'B minor',   highlight:  76.0, artist: 'Lemon Knife' },
    { file: 'ship_of_theseus', bpm: 133, key: 'D major',   highlight: 135.0, artist: 'Lemon Knife' },
    { file: 'space_gambler',   bpm: 94,  key: 'A♭ minor',  highlight: 181.0, artist: 'Lemon Knife' },
  ],
  // 페이즈명은 'EDM'이지만 실제 트랙은 모두 House 장르 (1000 Handz dancehouse 앨범)
  EDM: [
    { file: 'handz_strobe',               bpm: 128, key: 'D minor', highlight:  90.0, artist: '1000 Handz' },  // Deadmau5 cover · Camelot 7A
    { file: 'handz_in_search_of_sunrise', bpm: 130, key: 'D minor', highlight: 135.0, artist: '1000 Handz' },  // Tiesto cover · 7A
    { file: 'handz_faxing_berlin',        bpm: 128, key: 'A minor', highlight: 167.0, artist: '1000 Handz' },  // Deadmau5 cover · 8A
  ],
};

const PHASES = Object.keys(BGM_MANIFEST);

/**
 * 시드 기반 페이즈별 BGM 트랙 선택.
 * XorShift32 기반 SeededRandom 외부에서 주입 (tree-shaking, 테스트성)
 * @param {{ next(): number }} rng — 0~1 사이 균등 분포 함수
 * @returns { JAZZ: trackEntry, CLASSICAL: trackEntry, ... }
 */
export function selectBgmBySeed(rng) {
  const out = {};
  for (const phase of PHASES) {
    const pool = BGM_MANIFEST[phase];
    out[phase] = pool[Math.floor(rng.next() * pool.length)];
  }
  return out;
}

/** 실제 audio src 빌더 — Vite import.meta.glob에서 빌드된 hash URL 반환 */
export function bgmSrc(phase, file) {
  const key = `../assets/bgm/${phase.toLowerCase()}/${file}.mp3`;
  const url = BGM_MODULES[key];
  if (!url) {
    console.warn(`[bgmSrc] BGM 미존재: ${key} — assets/bgm/${phase.toLowerCase()}/ 안에 ${file}.mp3 있는지 확인`);
  }
  return url || '';
}
