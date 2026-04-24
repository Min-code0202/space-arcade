# wordmemory

단어 외우기 미니게임 백엔드 모듈.

공통 게임 프레임워크가 라이프사이클을 호출하면 이 모듈이 단어 분배·실시간 랭킹·점수 검증을 담당한다.

## 게임 규칙

- 암기 단계 (기본 30초) → 입력 단계 (기본 60초) → 종료
- 점수 = 맞힌 단어 개수
- 공동 순위 = 같은 점수면 같은 순위, 다음 순위는 건너뜀 (1, 2, 3, 3, 5)

## 외부 통합 진입점

```java
@Autowired WordMemorySession wordMemorySession;

// 게임 시작 (공통 프레임워크가 라운드 시작 시 호출)
wordMemorySession.startGame(
    sessionId,                    // 방+라운드로 만든 고유 ID
    new WordMemoryConfig(30, 60, 30),
    Map.of(                       // userId → nickname
        "user1", "철수",
        "user2", "영희"
    )
);

// 게임 종료 (전원 제출 또는 타임아웃 시 호출)
GameResult result = wordMemorySession.finishGame(sessionId);
```

`WordMemorySession`만 외부에 노출하면 충분. 나머지(`WordMemoryScoreService`, `LeaderboardBroadcaster` 등)는 내부 협력자.

## STOMP 토픽

### 클라이언트 → 서버 (subscribe `@MessageMapping`)

| 목적지 | 메시지 | 용도 |
|---|---|---|
| `/app/game/word-memory/{sessionId}/progress` | `ProgressMessage { score }` | 정답 시 200ms throttle된 진행도 |
| `/app/game/word-memory/{sessionId}/submit` | `FinalSubmitMessage { correctWords[] }` | 최종 제출 (서버 검증) |

### 서버 → 클라이언트

| 목적지 | 페이로드 | 용도 |
|---|---|---|
| `/user/queue/game/word-memory/start` | `StartPayload { serverStartAt, memorizeDurationSec, inputDurationSec, words[] }` | 게임 시작 (개인 채널 — 셔플된 단어) |
| `/user/queue/game/word-memory/leaderboard` | `LeaderboardSnapshot { leader, neighbors[], myRank, totalPlayers, serverTime }` | 500ms 틱마다 개인화 랭킹 |
| `/topic/game/word-memory/{sessionId}/result` | `GameResult { rankings[], endedAt }` | 게임 종료 시 방 전체 |

## 설정

`WordMemoryConfig` (record, Bean Validation):
```java
new WordMemoryConfig(
    Integer memorizeDurationSec,  // 10~120 (기본 30)
    Integer inputDurationSec,     // 30~300 (기본 60)
    Integer wordCount             // 10~60  (기본 30)
)
```

`game_definitions.config_json`에 저장하면 `@Valid`로 자동 검증됨.

## Redis 키 스키마

| 키 | 타입 | 용도 | TTL |
|---|---|---|---|
| `wm:session:{sessionId}:scores` | ZSET (userId → score) | 점수 랭킹 | 10분 |
| `wm:session:{sessionId}:nicks` | HASH (userId → nickname) | 닉네임 캐시 | 10분 |
| `wm:session:{sessionId}:player:{userId}` | String (PlayerGameState JSON) | 할당 단어 (제출 검증용) | 10분 |

정상 종료 시 `WordMemorySession.finishGame()`이 모두 명시 삭제. TTL은 비정상 종료 대비 안전망.

## 단어 풀

- `resources/words/korean.txt` — 1단어/1줄, `#` 주석/빈 줄 무시
- 현재 약 2,400개 한글 단어 (1~3글자)
- `WordBankProvider`가 앱 시작 시 `@PostConstruct`로 로드해 메모리 유지
- 파일 로드 실패 시 60개 한글 fallback 동작

다른 언어 추가하려면:
1. `words/{language}.txt` 작성
2. `WordBankProvider.WORD_FILE` 변경 또는 다중 뱅크로 확장

## 핵 방지

| 메시지 | 신뢰 정책 | 검증 |
|---|---|---|
| `ProgressMessage` | 클라 신뢰 | `@Valid` 음수/상한 체크만 (랭킹 연출용이라 약간 틀려도 무해) |
| `FinalSubmitMessage` | 서버 검증 | `WordMemoryValidator`가 (할당 단어 ∩ 클라 제출) 교집합으로 점수 재계산 |

클라가 "100개 맞췄음" 주장해도 서버 할당 단어 풀에 없으면 0점.

정규화 규칙은 FE의 `word-memory/src/utils/normalize.ts`와 반드시 동일:
```java
raw.trim().toLowerCase(Locale.ROOT)
```
`Locale.ROOT` 필수 — 시스템 로케일 영향 차단 (터키어 i 문제 등).

## 실시간 랭킹 전략

- 이벤트 드리븐 ❌ (100명 × 초당 3회 × 100명 fanout = 30,000 msg/s)
- 전체 브로드캐스트 ❌ (100명 × 100줄 = 10,000줄/tick)
- ✅ **개인화 스냅샷 500ms 틱** (각자 1등 + 위 2명 + 나 + 아래 2명 = 6줄)

`LeaderboardBroadcaster`가 `@Scheduled(fixedRate = 500)`으로 활성 세션 순회하며 개인 채널 push.

`@Scheduled` 활성화는 `config/WordMemorySchedulingConfig`에서 `@EnableScheduling`으로 처리 (모듈 범위 격리 — `BeApplication`을 건드리지 않음).

## 디렉토리 구조

```
domain/wordmemory/
├── README.md
├── WordMemorySession.java               # 게임 라이프사이클 진입점
├── WordBankProvider.java                # 단어 파일 로더 (@PostConstruct)
├── config/
│   ├── WordMemoryConfig.java            # 게임 설정 record
│   └── WordMemorySchedulingConfig.java  # @EnableScheduling (모듈 범위)
├── domain/
│   ├── WordBank.java                    # 단어 선택 + 플레이어별 셔플
│   └── PlayerGameState.java             # 할당 단어 record (Redis 저장)
├── controller/
│   └── WordMemoryMessageController.java # STOMP @MessageMapping
├── service/
│   ├── WordMemoryScoreService.java      # Redis ZSET 점수 관리
│   ├── LeaderboardAssembler.java        # 공동순위 계산 + DTO 조립
│   ├── LeaderboardBroadcaster.java      # 500ms 틱 @Scheduled
│   └── WordMemoryValidator.java         # 최종 제출 검증
└── dto/
    ├── inbound/
    │   ├── ProgressMessage.java
    │   └── FinalSubmitMessage.java
    └── outbound/
        ├── StartPayload.java
        ├── LeaderboardSnapshot.java
        └── GameResult.java
```

`be/src/main/resources/words/korean.txt` — 단어 풀.

## 테스트

`be/src/test/java/com/ssafy/be/domain/wordmemory/`:
- `WordBankTest` — 셔플 재현성, count 초과 예외, 멤버 보존 + 순서 차이
- `WordMemoryValidatorTest` — normalize 6 케이스 (FE 동등성 포함)
- `LeaderboardAssemblerTest` — 공동 순위 6 케이스 (전원 동점 / 부분 동점 / 전부 다름 등)
- `WordMemorySessionTest` — startGame/finishGame 통합 시나리오 (Mockito)

```bash
./gradlew test --tests "com.ssafy.be.domain.wordmemory.*"
```

## 다른 팀원이 통합할 때 체크리스트

1. **게임 시작 트리거**: 라운드 시작 시점에 `wordMemorySession.startGame(...)` 호출
2. **세션 ID**: 방 ID + 라운드 번호 등으로 고유한 문자열 생성해서 전달
3. **참가자 맵**: `Map<userId, nickname>` 정확히 채워서 전달 (랭킹 표시용)
4. **타임아웃 처리**: 90초 + 여유분 후 `wordMemorySession.finishGame(sessionId)` 호출
5. **`onSubmit` 후 종료 감지**: `WordMemoryMessageController.onSubmit`의 TODO 위치에 "전원 제출 시 finishGame 호출" 로직 연결
6. **Principal**: STOMP CONNECT 시 JWT에서 추출된 userId가 `Principal.getName()`으로 들어와야 함

## 알려진 제약

- 한 세션 동시 100명까지 검증됨 (그 이상은 500ms 틱 처리 시간 모니터링 필요 — `LeaderboardBroadcaster` 로그 참조)
- `@Scheduled` 기본 단일 스레드 — 활성 세션 많아지면 `TaskScheduler` 풀 설정 필요
- 단어 풀이 60개 미만이면 warn 로그 (게임은 동작하지만 다양성 떨어짐)
