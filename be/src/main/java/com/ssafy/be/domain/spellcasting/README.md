# SPELL_CASTING (마법 영창)

## 개요

화면에 표시된 4-룬 시퀀스(D/F/J/K)를 순서대로 입력하는 단순 시퀀스 게임.
시퀀스 한 개를 완성하면 마법이 발사되고 다음 시퀀스가 더 길어진다.

- **라운드 길이**: 60초 (`SpellCastingHandler.DURATION_SEC`)
- **시드 분배**: 모든 플레이어에게 동일한 `seed` (멀티 공정성). 시퀀스 생성은 클라가 SeededRandom으로 동일하게 풀어냄.
- **시퀀스 길이 곡선**: `length(idx) = min(BASE + floor(idx / DIVISOR), MAX)` — Phase A FE constants와 동일.
- **콤보 캡**: 5 (튜닝 가능). 1콤보당 +1배수, 캡 도달 시 고정.
- **틀림 처리**: 콤보만 0으로 리셋, cursor 진행 X. 게임아웃 X. (FE에서 0.5초 lockout 추가됨)

## 프로토콜

| 이벤트 | 방향 | 페이로드 | 설명 |
|---|---|---|---|
| `SPELL_CASTING_JOIN` | 클→서 | 없음 | 게임 진입 시그널. 서버가 START 페이로드 회신 |
| `SPELL_CASTING_START` | 서→클 (PRIVATE) | `SpellCastingStartResponse` | seed/durationSec/콤보캡/길이곡선 파라미터 |
| `SPELL_CASTING_PROGRESS` | 클→서 | `ProgressMessage { score: int }` | throttle된 누적 점수 (클라 신뢰) |
| `SPELL_CASTING_LEADERBOARD` | 서→클 (PRIVATE, 500ms) | `LeaderboardSnapshot` | 1등 + 내 주변 ±2 |
| `SPELL_CASTING_END` | 서→클 (BROADCAST) | `SpellCastingEndResponse` | 최종 랭킹 + 누적 저장 완료 |

`SUBMIT` 이벤트 없음 — 1단계는 PROGRESS 누적값 신뢰. 부정행위 방지(시드+입력 history 서버 재계산)는 후속 PR.

## 구조

```
spellcasting/
├── README.md                                # (이 문서)
├── service/
│   ├── SpellCastingHandler.java            # GameHandler 구현 (init/start/end + onJoin/onProgress)
│   ├── SpellCastingScoreService.java       # Redis ZSET (key prefix: st:)
│   ├── LeaderboardAssembler.java            # 공동순위 + 닉네임 조인
│   └── LeaderboardBroadcaster.java          # @Scheduled(500ms) 개인화 push
├── handler/
│   ├── SpellCastingJoinEventHandler.java
│   └── SpellCastingProgressEventHandler.java
├── dto/
│   ├── inbound/ProgressMessage.java
│   └── outbound/
│       ├── SpellCastingStartResponse.java
│       ├── SpellCastingEndResponse.java
│       └── LeaderboardSnapshot.java
└── config/SpellCastingSchedulingConfig.java
```

GameHandler 구현체에 `@Service` 어노테이션이 붙어 있어 `GameHandlerRegistry` (be `domain/game/service/GameHandlerRegistry.java`) 가 자동 매핑한다. 별도 등록 불필요.

## Redis 키 스키마

```
st:session:{sessionId}:scores   ZSET(userId → score)
st:session:{sessionId}:nicks    HASH(userId → nickname)
```

세션 TTL 10분. 정상 종료 시 명시적 cleanup.

## WordMemory와의 차이점

| 항목 | WORD_MEMORY | SPELL_CASTING |
|---|---|---|
| 시드 분배 | 개인별 (sessionSeed XOR userId) | 공통 (모두 동일) |
| 라운드 길이 | 90초 (30 암기 + 60 입력) | 60초 단순 |
| 페이로드 | 셔플된 단어 30개 | seed + 게임 파라미터 |
| 서버 검증 | SUBMIT으로 (단어 교집합) | 없음 (1단계, 클라 PROGRESS 신뢰) |
| Score key | `wm:` | `st:` |

## 게임 등록 (운영 시 1회)

`game` 테이블에 SPELL_CASTING 행이 없으면 `loadNextGame` 이 매핑을 못 찾아 라운드가 시작되지 않는다. `GameAdminController` 로 등록:

```bash
curl -X POST http://localhost:8080/api/v1/games \
  -H "Content-Type: application/json" \
  -d '{
    "type": "SPELL_CASTING",
    "title": "마법 영창",
    "description": "화면의 룬 시퀀스를 D/F/J/K로 입력해 마법을 발사하세요. 콤보가 길수록 점수 배율 ↑.",
    "estimatedSeconds": 60,
    "config": {},
    "author": "민재08"
  }'
```

(현재 `config` 필드는 사용 안 함 — `SpellCastingHandler` 의 상수가 권위. 향후 동적 튜닝이 필요하면 `SpellCastingConfig` 추가)

## 후속 PR 후보

- **부정행위 방지**: 클라가 SUBMIT으로 입력 시퀀스 history(or 정답 카운트)를 보내면 서버가 시드+규칙으로 재계산해서 검증.
- **튜닝**: 콤보 캡 5 → 6/7 상향, 시퀀스 길이 곡선, 시퀀스 완성 보너스 점수 — 플레이 데이터 보고 결정.
- **동적 config**: 운영자가 GameAdminController로 라운드 길이/콤보 캡 등을 바꾸려면 `SpellCastingConfig` record 추가 + `Handler` 가 DB에서 읽어 사용.
