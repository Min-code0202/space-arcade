# IN THE HEXAGON (인더헥사곤)

## 게임 개요

| 항목 | 내용 |
| --- | --- |
| 장르 | 회전 회피 + 리듬 액션 |
| 테마 | Music Era Tour — Jazz → Classical → Hiphop → Rock → EDM(House) 5 시대 음악 무대 |
| 제한 시간 | 60초 (페이즈당 12s × 5) |
| 플레이 방식 | 싱글 플레이 (방 단위 동시 진행, 같은 시드로 동일 맵 + 동일 BGM 조합) |
| 점수 산정 | `coinScore` 단일치 — 벽 통과 + close-call 보너스 + 콤보 마일스톤 합계 |

## 게임 흐름

**시작**

- 클라이언트가 `IN_THE_HEXAGON_READY` 송신 → 서버가 시드 포함 `IN_THE_HEXAGON_START` 전송
- 시드로 ① 5 페이즈 BGM 선택 (3⁵ = 243가지 조합), ② 선택된 BPM 기반 wall map pre-generation
- 6초 카운트다운 (튜토리얼 가이드 시간 확보 — 각 숫자 1.5s × 4단계)

**조작**

- `←` / `→` 또는 `A` / `D` — 플레이어 회전 (중심 폴리곤 둘레 시계/반시계)
- `Shift` — 부스트 (대시, 쿨다운 있음)
- `Esc` 또는 `P` — 일시정지

**페이즈 시스템 (12초 × 5 = 60초)**

| 페이즈 | 폴리곤 변 | 회전 속도 | 벽 속도 | 비트 단위 spawn (`beatsPerWall`) | 무드 |
| --- | --- | --- | --- | --- | --- |
| JAZZ | 4각형 | 8.0 rad/s | 270 px/s | 1.5 비트 (스윙 dotted-quarter) | 황금 재즈 스피크이지 |
| CLASSICAL | 5각형 | 8.4 | 305 | 2.0 비트 (오케스트라 half note) | 아이보리 콘서트홀 |
| HIPHOP | 6각형 | 8.7 | 320 | 1.5 비트 (boom-bap 그루브) | 오렌지 스트리트 |
| ROCK | 7각형 | 9.0 | 340 | 1.5 비트 (드라이빙 펄스) | 크림슨 메탈 아레나 |
| EDM | 원형 (∞) | 9.3 | 355 | 1.5 비트 (4-on-floor) | 마젠타 네온 드롭존 |

페이즈 전환 시 폴리곤 morph 0.5s + BGM 250ms 크로스페이드 + 게이트 이펙트.

**벽 패턴 기믹 (시드 기반 ±30% 변주)**

- JAZZ: swing — gap center가 sin파로 좌우 스윙 (재즈 improv)
- CLASSICAL: pulsing — 벽이 호흡하듯 두께 변동
- HIPHOP: syncopation — 패턴 `[1.0, 0.7, 1.3, 1.0]` 반복으로 박자 변주
- ROCK: thrash — 4~15% 확률로 2연속 벽 (POST_MUL로 회복 윈도우)
- EDM: spiral triplet (5~14%), drop zone (페이즈 후반 silence + burst 3개)

**충돌 / 회복**

- 원형 히트박스 (player.HITBOX = 6, R = 72에서 회전)
- 피격 시 1.0s 무적 + 깜빡임, 콤보 0
- close-call (벽 가장자리 0.65 within) → 보너스 +150 + 콤보 +2

**종료 조건**

- 60초 생존 → `_finish('cleared')` (마지막 EDM 페이즈 클린 시 +3000 보너스)
- 피격 시 게임 종료 없음 — 무적 후 계속 진행 (총 missCount만 카운트)
- 클라이언트가 `IN_THE_HEXAGON_END_MINIGAME` 송신

## 화면 구성

| 영역 | 내용 |
| --- | --- |
| 상단 | 타이머 / 콤보 / coinScore / closeCallCount / 현재 페이즈 / 페이즈 전환 경고 (800ms 전) |
| 중앙 | 캔버스 게임 영역 (CX=480, CY=270, 폴리곤 둘레 회전) |
| 우측 | RankingBoard — 라이브 랭킹 (서버 push) |
| 종료 직후 | VictoryBanner 1.4s + 결과창 |

**제약 (DASH와 동일)** — 16:9 fixed, HUD 박스 안 absolute, 키보드 포커스 의존

## 기술 구현

| 항목 | 내용 |
| --- | --- |
| 렌더링 | Canvas 2D API, 논리 960×540 → CSS 2× 스케일 |
| 게임 루프 | `requestAnimationFrame` |
| 물리 | 벡터 회전 (각도/반지름 좌표계), 벽 shrink (`SPAWN_R: 440 → DESPAWN_R: 40`) |
| 입력 처리 | 동시 입력 Set (대각/부스트 동시 가능) |
| 충돌 판정 | 원형 (제곱 거리 비교 — sqrt 생략) |
| 맵 생성 | XorShift32 시드 PRNG, 60s 전체 wall map pre-generation, BPM 기반 동적 spawn 간격 |
| 음악 동기화 | 선택 BGM의 BPM × `beatsPerWall` = wall spawn 간격 (s). 비트 정렬 자동 |
| BGM | HTMLAudioElement + 250ms 크로스페이드, 페이즈 전환 시 highlight offset으로 seek |
| 효과음 | 미구현 (Phase 2) — DASH SoundManager.js 패턴 재사용 가능 |

## BGM 시스템

### 시드 → 5페이즈 BGM 선택

```js
// bgmManifest.js — 페이즈당 3트랙, 시드로 1개 픽
const bgmRng = new SeededRandom(((seed * 2654435761) ^ 0x9e3779b9) >>> 0);
const selectedBgms = selectBgmBySeed(bgmRng);
// 결과: { JAZZ: {...}, CLASSICAL: {...}, ... } 5개
```

**3⁵ = 243가지 조합**, 같은 시드 = 같은 BGM 셋 + 같은 패턴.

### 트랙 풀 (15곡, 모두 CC-BY 또는 CC0)

| 페이즈 | 트랙 1 | 트랙 2 | 트랙 3 |
| --- | --- | --- | --- |
| JAZZ | swing_has_swung (97 BPM, 빅밴드 1930-40s) | speakeasy (103, 1920s 금주법시대) | strollin_cat (73, 스윙+초기록) |
| CLASSICAL | sugar_plum (109) | sinfonia_5 (108) | divertimento_k131 (136) |
| HIPHOP | real_joint (94) | devolution (94) | bap_boom (90) |
| ROCK | glide (82) | ship_of_theseus (133) | space_gambler (94) |
| EDM (House) | handz_strobe (128) | handz_in_search_of_sunrise (130) | handz_faxing_berlin (128) |

### 라이선스 크레딧

```
Music:
- Shane Ivers (silvermansound.com) — CC-BY 4.0  [JAZZ × 3]
- Kevin MacLeod (incompetech.com)  — CC-BY 4.0  [CLASSICAL × 3]
- Ketsa (Ketsa.uk)                  — CC-BY 4.0  [HIPHOP × 3]
- Lemon Knife                        — CC-BY 4.0  [ROCK × 3]
- 1000 Handz (1000Handz.com)         — CC-BY 4.0  [EDM × 3]
```

### 하이라이트 자동 검출

`scripts/analyze_bgm_highlights.py` — 1초 RMS 윈도우 + 12s 슬라이딩 평균, 인트로/아웃트로 -10% 페널티. 결과 `bgmHighlights.json` (트랙별 최고 에너지 12s 시작 초). `AudioManager.playPhase` 시 `el.currentTime = highlight`로 seek해 코러스/드롭부터 노출.

### 다운로드 자동화

`scripts/fetch_bgm.sh` — FMA 트랙 페이지에서 MP3 hash 추출 → `public/music_asset/bgm/{phase}/{file}.mp3` 직접 다운. 트랙 추가/교체 시 한 줄 수정 후 재실행.

## 점수 산정 (단일 score 합성)

```
coinScore = Σ PASS_POINTS(100) + close-call (CLOSE_CALL_BONUS 150 × 횟수)
          + 콤보 마일스톤 보너스 + 페이즈 퍼펙트 보너스

콤보 마일스톤: ×10 +500, ×25 +1500, ×50 +5000
페이즈 퍼펙트 (해당 페이즈 miss 0): JAZZ +1000 → EDM +3000
close-call 콤보: +2 (일반 통과 +1)
```

**플랫폼 총점 적재**: 게임 종료 시 `RoomTotalScoreRepository.save(roomId, userId, coinScore)` — 단일 score 누적.

## 서버 통신 — 공통 플랫폼 GameHandler 계약

### 라이프사이클

```
GAME_START (호스트 → 서버)
  → GameService.startGame
  → GAME_LOAD broadcast
  → 3초 후 GameExecutor.execute
  → InTheHexagonHandler.init(room)   — match seed + 모든 player record + BGM 선택 결정
  → InTheHexagonHandler.start(room)  — IN_THE_HEXAGON_START broadcast + ranking ticker

[게임 진행 — BGM 5트랙 페이즈 전환마다 크로스페이드]

InTheHexagonHandler.end(room)        — 멱등
  → RoomTotalScoreRepository.save × N
  → ranking ticker 취소 + audio.stop
  → eventPublisher.publishEvent(new GameEndedEvent(roomId))
```

### 게임별 STOMP 이벤트

| 방향 | EventType | Channel | Payload |
| --- | --- | --- | --- |
| C→S | `IN_THE_HEXAGON_READY` | `/app/room/{roomId}` | `{}` (세션 바인딩) |
| C→S | `IN_THE_HEXAGON_SCORE_UPDATE` | `/app/room/{roomId}` | `{ score, combo, sentAt }` |
| C→S | `IN_THE_HEXAGON_END_MINIGAME` | `/app/room/{roomId}` | `{ score }` |
| S→C | `IN_THE_HEXAGON_START` | `/topic/room/{roomId}` (BROADCAST) | `HexagonStartPayload { matchId, serverNow, scheduledStartAt, seed }` |
| S→C | `IN_THE_HEXAGON_RANKING_UPDATE` | `/user/queue/private` (PRIVATE) | `HexagonRankingUpdatePayload { rank, score, participants[], updatedAt }` |

### Envelope (양방향 대칭)

```json
{ "eventType": "IN_THE_HEXAGON_START", "payload": { ... } }
```

### 오류 / 끊김 처리

DASH와 동일 — `BusinessException`(도메인) / `WebSocketException`(STOMP), 라우터에서 변환. `HexagonDisconnectListener`로 자동 종료 트리거.

## 게임 모듈 인터페이스 (props)

```ts
interface InTheHexagonGameProps {
  roomId: string;
  myNickname: string;
  socket: Client;
  onEnd: (score: number) => void;
}
```

DASH와 시그니처 동일.

## 자율 영역

| 항목 | 결정 |
| --- | --- |
| 내부 상태 저장 | Redis (`HexagonMatchRepository`, `HexagonPlayerRepository`) — 키 `inthehexagon:room:{roomId}:match`/`:player:{userId}`, TTL 1d |
| 라운드 구성 | 단일 라운드 60s (12s × 5 페이즈) |
| 점수 계산 규칙 | 위 「점수 산정」 |
| 클라 이벤트 | 위 표 5개 |
| 제출/채점 | 클라이언트 자체 채점 → `END_MINIGAME`에 최종 score 동봉 |
| BGM 선택 | 시드 기반 결정적 (3⁵ 조합) |
| Wall spawn timing | BPM × beatsPerWall (페이즈별 다름) |

## 알려진 한계 / 후속 작업

1. 효과음 미구현 — 페이즈 전환/벽 통과/피격 SFX 추가 필요 (DASH SoundManager 재사용)
2. 음악 정밀 동기화 — 현재는 spawn 간격만 BPM 정렬, audioCtx.currentTime 기반 마스터 클럭 미적용 (드리프트 가능성)
3. 큰 PNG 배경 (`music_asset/bg_*.png` 평균 3-4MB × 5장 = 16MB) WebP 변환 시 70% 절감 가능
4. `width: 100vw / 100vh` 사용 — 플랫폼 임베딩 방식 확정 후 100% 변경 검토
5. `GameModuleProps`에 `roomId` 미포함 시 URL parse fallback 필요

## 게임 화면 초기

(스크린샷 추가 예정 — `npm run dev` 후 카운트다운 화면 캡처)
