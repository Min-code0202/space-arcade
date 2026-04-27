# DASH DASH (대쉬대쉬)

## 게임 개요

| 항목 | 내용 |
| --- | --- |
| 장르 | 사이드스크롤 리듬 액션 |
| 테마 | 판타지 던전 — Arcane(고성) → Astral(밤하늘) → Reversal(지하동굴) → Inferno(용암) |
| 제한 시간 | 60초 |
| 플레이 방식 | 싱글 플레이 (방 단위 동시 진행, 같은 시드로 동일 맵) |
| 점수 산정 | `coinScore` 단일치 — 코인×콤보 멀티 + 콤보 마일스톤 보너스 + 페이즈 퍼펙트 보너스 합계 |

## 게임 흐름

**시작**

- 클라이언트가 `DASH_DASH_READY` 송신 → 서버가 시드 포함 `DASH_DASH_START` 전송
- 시드로 맵 사전 생성 (`MapGenerator.generateMap(seed)`) — 동일 시드는 동일 맵
- 3초 카운트다운 후 자동 진행 (튜토리얼 텍스트 동시 노출)

**조작**

- `Space` 또는 `↑` — 점프 (한 번씩 눌러 한 번 점프, 연타 점프 불가)
- `Esc` 또는 `P` — 일시정지
- FLIGHT 페이즈에서는 같은 키가 상하 방향 토글로 전환 (지속 비행)

**페이즈 시스템 (시드 기반 가변, 항상 60s)**

- NORMAL (Arcane) — 표준 지상 점프
- FLIGHT (Astral) — Space 토글로 상승/하강 비행, 천장 ↔ 바닥 자유 이동
- FLIP (Reversal) — 중력 역전, 천장에 붙어 점프
- EXTREME (Inferno) — 마지막 페이즈, 속도 ×1.40 (490 → 686 px/s), 즉시 재점프 강요
- 페이즈 전환 시 게이트 스프라이트 + 1.0s 전환 효과음

**총알/장애물 종류**

- 정적: spike, block, stair_set, block_spike, spike_block_spike, ghost_pillar, moving_platform, swinging_axe
- 동적: fireball (low/high/wall/ceil/rhythm), lava_pit, lava_fireball, astral_orb (FLIGHT 전용)
- 천장 변형: spike_ceil_*, block_ceil, fireball_ceil (FLIP 전용)

**충돌 / 회복**

- AABB 히트박스 (스프라이트보다 작음 — 36×36 vs 56×56)
- 피격 시 1.0s 무적 + 깜빡임, 콤보 0으로 리셋, missCount++
- 즉사 없음 — 무적 동안 재진입 가능

**종료 조건**

- 60초 경과 → `_finish('cleared')` (페이즈 퍼펙트 시 EXTREME 보너스 +3000)
- 맵 끝 finish gate 통과 → `_finish('cleared')`
- 클라이언트가 `DASH_DASH_END_MINIGAME` 송신

## 화면 구성

| 영역 | 내용 |
| --- | --- |
| 상단 | 타이머 / 콤보 / coinScore / missCount / 현재 페이즈 |
| 좌측 (페이즈 전환 시) | 마일스톤 팝업 (×10/×25/×50 CHAIN/STREAK/PERFECT) |
| 중앙 (전체) | 캔버스 게임 영역 (플레이어 x=120, floor y=480, ceil y=60) |
| 우측 | RankingBoard — 라이브 랭킹 (서버 push), 미연결 시 더미 표시 |
| 종료 직후 | VictoryBanner 1.0s — 결과창 직전 전환 |

**제약 (플랫폼 임베딩 시 한계)**

- 16:9 aspect ratio 강제 — 컨테이너가 다른 비율이면 letterbox 발생
- HUD/RankingBoard는 16:9 박스 안에 absolute, 외부 셸 UI와 z-index 충돌 없음
- 키보드 포커스 의존 — 캔버스 미포커스 시 Space는 페이지 스크롤 트리거 (`e.preventDefault()` 적용 중)

## 기술 구현

| 항목 | 내용 |
| --- | --- |
| 렌더링 | Canvas 2D API, 논리 960×540 → CSS 2× 스케일, `imageSmoothingEnabled: true` (DALL-E painterly) |
| 게임 루프 | `requestAnimationFrame`, `dt = min((ts - lastTime)/1000, 0.05)` (탭 전환 후 폭주 방지) |
| 물리 | `GRAVITY: 3750`, `JUMP_FORCE: -935`, MAX_FALL: 1700, AIR_TIME ≈ 0.526s, MAX_H ≈ 121px |
| 입력 처리 | `keydown`/`keyup` + edge-trigger (`!input.jump` 가드로 한 번씩만 점프) |
| 충돌 판정 | AABB + swept (전 프레임 + 현 프레임 Y 범위 검사 — 고속 터널링 방지) |
| 맵 생성 | XorShift32 시드 PRNG → 게임 시작 전 전체 맵 pre-generation, 모든 클라이언트 동일 |
| 효과음 | Web Audio API 순수 합성 (`SoundManager.js`) — 6 SFX, 외부 에셋 0 |
| 점수 매니저 | 코인 멀티 1.2/1.5/2.0× (콤보 vs 총 장애물 N), 마일스톤 +500/+1500/+5000, 페이즈 퍼펙트 +1000~3000 |
| 상태 동기화 | `onStateChange` 콜백 100ms throttle, React HUD 갱신 |

## 효과음 (6종, sfxr 풍 합성)

| 트리거 | 사운드 | 위치 |
| --- | --- | --- |
| 점프 | 220→440Hz square chirp 0.10s | `_bindInput` 점프 키 |
| 코인 | 880→1320Hz sine 2음 | `_onCoin` |
| 피격 | 800Hz lowpass noise 0.18s | `_onHit` |
| 마일스톤 | C5→E5→G5→C6 square 아르페지오 | `_onPassed` 마일스톤 |
| 페이즈 전환 | 180→720Hz sawtooth sweep | `_enterPhase` |
| 클리어 | C5→E5→G5→C6→E6 triangle 팡파레 | `_finish` |

`SoundManager.unlock()`은 첫 키 입력에서 호출 — 브라우저 autoplay 정책 우회.

## 점수 산정 (단일 score 합성)

```
coinScore = Σ(코인 × 콤보 멀티) + 콤보 마일스톤 보너스 + 페이즈 퍼펙트 보너스

콤보 멀티 (combo vs N=총 장애물):
  combo ≤ N×0.2 → 1.2×
  combo ≤ N×0.5 → 1.5×
  combo > N×0.5 → 2.0×

콤보 마일스톤 (1회성):
  ×10 CHAIN     +500
  ×25 STREAK    +1500
  ×50 PERFECT   +5000

페이즈 퍼펙트 (해당 페이즈 miss 0):
  NORMAL  +1000
  FLIGHT  +1500
  FLIP    +2000
  EXTREME +3000
```

**플랫폼 총점 적재**: 게임 종료 시 `RoomTotalScoreRepository.save(roomId, userId, coinScore)` — 단일 score (zIncrBy 누적). 게임 내 다중기준 랭킹(missCount asc → coinScore desc → maxCombo desc)은 라이브 표시용으로만 사용.

## 서버 통신 — 공통 플랫폼 GameHandler 계약

### 라이프사이클 (백엔드 자동 호출)

```
GAME_START (호스트 → 서버)
  → GameService.startGame
  → GAME_LOAD broadcast (플랫폼 셸이 게임 모듈 마운트)
  → 3초 후 GameExecutor.execute(room, game)
  → DashDashHandler.init(room)   — match seed 생성, 모든 참가자 player record 부트스트랩
  → DashDashHandler.start(room)  — DASH_DASH_START broadcast + 300ms ranking ticker 시작

[게임 진행]

DashDashHandler.end(room)         — 멱등 (match.finalRankingPublished 플래그)
  → RoomTotalScoreRepository.save × N
  → ranking ticker 취소
  → eventPublisher.publishEvent(new GameEndedEvent(roomId))
  → GameService.onGameEnded → GAME_INTERMEDIATE_RANK 또는 GAME_END 자동 발행
```

### 게임별 STOMP 이벤트 (`RoomEventType` 등록)

| 방향 | EventType | Channel | Payload |
| --- | --- | --- | --- |
| C→S | `DASH_DASH_READY` | `/app/room/{roomId}` | `{}` (세션 바인딩 + 늦은 클라용 START 재전송) |
| C→S | `DASH_DASH_SCORE_UPDATE` | `/app/room/{roomId}` | `{ score, combo, sentAt }` |
| C→S | `DASH_DASH_END_MINIGAME` | `/app/room/{roomId}` | `{ score }` |
| S→C | `DASH_DASH_START` | `/topic/room/{roomId}` (BROADCAST) | `DashStartPayload { matchId, serverNow, scheduledStartAt, seed }` |
| S→C | `DASH_DASH_RANKING_UPDATE` | `/user/queue/private` (PRIVATE per-user) | `DashRankingUpdatePayload { rank, score, participants[], updatedAt }` |

### 서버 → 클라이언트 envelope (대칭 표준)

```json
{
  "eventType": "DASH_DASH_START",
  "payload": { ... }
}
```

### 오류 처리

- 도메인 예외(`PLAYER_NOT_IN_ROOM`, `ROOM_NOT_FOUND` 등) → `BusinessException`
- STOMP 경계 예외(`INVALID_PAYLOAD`, `FAILED_AUTHENTICATION`) → `WebSocketException`
- EventHandler 라우터에서 `BusinessException` catch → `WebSocketException`으로 변환해 advice가 `/user/queue/errors`로 라우팅

### 연결 끊김

`SessionDisconnectEvent` → `DashDashDisconnectListener` → `handler.handleDisconnect(sessionId)` → 해당 player `disconnected: true` → `endIfAllFinished` 트리거 (전원 finished/disconnected이면 자동 종료)

## 게임 모듈 인터페이스 (props)

```ts
// fe 통합 셸이 마운트할 때 주입
interface DashDashGameProps {
  roomId: string;       // STOMP publish 경로용
  myNickname: string;
  socket: Client;       // STOMP 클라이언트
  onEnd: (score: number) => void;
}
```

자체 구독: `/topic/room/{roomId}`(START broadcast) + `/user/queue/private`(RANKING_UPDATE)
자체 발행: `DASH_DASH_READY` (마운트 시) → `*_SCORE_UPDATE` (라이브) → `*_END_MINIGAME` (피니시)

## 자율 영역

| 항목 | 결정 |
| --- | --- |
| 내부 상태 저장 | Redis (`DashMatchRepository`, `DashPlayerRepository`) — 키 `dashdash:room:{roomId}:match`/`:player:{userId}`, TTL 1d |
| 라운드 구성 | 단일 라운드 60s |
| 점수 계산 규칙 | 위 「점수 산정」 섹션 |
| 클라 이벤트 | 위 표의 5개 (READY/SCORE_UPDATE/END/START/RANKING_UPDATE) |
| 제출/채점 | 클라이언트 자체 채점 (캔버스 충돌 + scoreManager) → `END_MINIGAME`에 최종 score 동봉 |

## 알려진 한계 / 후속 작업

1. 에셋 (PNG/JPG, 30MB) — WebP 미적용. 절대경로(`/assets/...`) — 플랫폼이 sub-route로 마운트하면 base path 검토 필요
2. `width: 100vw / height: 100vh` 사용 — iframe 임베딩이면 OK, 모듈 임베딩이면 `100%`로 변경 필요
3. `GameModuleProps`에 `roomId`가 없는 플랫폼 표준이 확정되면 URL parse 또는 context로 전환

## 게임 화면 초기

(스크린샷 추가 예정 — `npm run dev` 후 카운트다운 화면 캡처)
