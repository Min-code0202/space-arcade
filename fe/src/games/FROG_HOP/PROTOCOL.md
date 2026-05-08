# FROG_HOP — BE 작업 명세 (전체)

다른 미니게임(`CARROT_RAID`, `BULLET_DODGE`)과 동일한 라이프사이클을 따른다. STOMP 채널/구독 규약 동일.

---

## 0. 게임 컨셉 요약 (BE 검증 참고용)

- 늪 위 무한 row 스크롤 게임. 캐릭터 자유 이동(↑↓←→ hold), 발판(돌멩이/연꽃) 위 안전, 물에서 악어와 부딪히면 즉사 후 출발점에서 다시.
- 게임 시간 **60초**. 점수 = **도달한 가장 먼 row × 10** (단순). 콤보·작은 잎 보너스 등 폐기.
- seed 결정성 — 같은 seed면 모든 클라가 동일한 발판/악어 패턴을 본다. 캐릭터 위치/입력은 클라 로컬.

---

## 1. 채널 (다른 게임과 동일)

- BE → 모든 클라이언트: `/topic/room/{roomId}` (브로드캐스트)
- BE → 단일 클라: `/user/queue/private` (개인 응답)
- 클라 → BE: `/app/room/{roomId}`

모든 메시지 envelope:
```json
{ "eventType": "FROG_HOP_*", "payload": { ... } }
```

---

## 2. 페이즈 타임라인 (총 75초)

`scheduledStartAt` 기준 모든 클라가 동시 시작.

| Phase    | 길이 | 용도                            |
| -------- | ---- | ------------------------------- |
| `info`   | 5s   | 게임 설명 오버레이              |
| `ready`  | 3s   | 카운트다운 (3-2-1)              |
| `play`   | 60s  | 실제 플레이                     |
| `result` | 7s   | 개인 결과 + 최종 랭킹           |

총 **75초**. FE가 `scheduledStartAt` 기준 절대시각으로 phase 자동 계산. BE는 phase 단위 추가 이벤트 불필요 (단일 START + 단일 END_MINIGAME 흐름).

---

## 3. 이벤트 명세

### 3-0. `FROG_HOP_READY` (FE → BE) — **필수, BE가 wait**

게임 모듈 mount 직후 FE가 1회 송신. **BE는 모든 참가자(또는 timeout)의 READY를 받으면**
`FROG_HOP_START`를 broadcast한다. 새로고침/재접속 사용자가 합류할 시간을 확보.

```json
{ "eventType": "FROG_HOP_READY", "payload": {} }
```

다른 게임도 같은 패턴 (예: `CARROT_READY`, `BULLET_DODGE_READY`).

---

### 3-A. `FROG_HOP_START` (BE → ROOM 또는 PRIVATE) — **필수**

**모든 참가자의 `FROG_HOP_READY` 수신 후** 1회 broadcast (또는 적절한 timeout 후 강제).
mount 전이면 `roomStore.consumeGameStart`가 buffer에서 꺼낸다.

```json
{
  "eventType": "FROG_HOP_START",
  "payload": {
    "matchId": "string",
    "serverNow": 1730000000000,
    "scheduledStartAt": 1730000005000,
    "seed": 42
  }
}
```

| 필드               | 타입            | 설명                                                       |
| ------------------ | --------------- | ---------------------------------------------------------- |
| `matchId`          | string          | 매치 식별자                                                |
| `serverNow`        | number / ISO    | 서버 송신 시각 (epoch ms 또는 ISO 문자열)                  |
| `scheduledStartAt` | number / ISO    | `info` phase 시작 절대시각                                 |
| `seed`             | number (uint32) | 맵 결정용 RNG seed. 동일 매치 모든 참가자 동일             |

> 권장: `epoch ms (number)` 통일. ISO 문자열도 허용 (FE의 `toEpochMs`가 흡수).

---

### 3-B. `FROG_HOP_SCORE_UPDATE` (FE → BE, 1초 throttled) — **수신만**

플레이 중 FE가 1초마다, 직전 송신과 다를 때만 보낸다. BE는 받아서 검증/저장.

```json
{
  "eventType": "FROG_HOP_SCORE_UPDATE",
  "payload": {
    "score": 240,
    "bestScore": 320,
    "row": 32
  }
}
```

| 필드        | 타입   | 설명                                             |
| ----------- | ------ | ------------------------------------------------ |
| `score`     | number | 현재 시도 점수 (사망 시 0으로 리셋)              |
| `bestScore` | number | 이번 게임 누적 최고 점수 (= 결과 점수)           |
| `row`       | number | 현재 도달한 최대 row                             |

> **구 필드 참고**: 옛 점프 모델의 `combo`는 폐기. 보내도 BE가 무시.

---

### 3-C. `FROG_HOP_RANKING_UPDATE` (BE → ROOM) — **권장**

FE 좌상단 실시간 랭킹 보드용. **1500ms 주기**로 broadcast, 직전 송신과 동일하면 skip.

```json
{
  "eventType": "FROG_HOP_RANKING_UPDATE",
  "payload": {
    "rankings": [
      { "nickname": "alice", "rank": 1, "score": 450 },
      { "nickname": "bob",   "rank": 2, "score": 320 }
    ]
  }
}
```

**효율성 가이드**
- 주기 **1500ms** (1초 너무 자주, 2초 약간 느림)
- 직전 rankings 배열과 모두 동일하면(점수/순위) skip → 정적 상태 0 메시지
- top10만 송신 (FE는 top5 + 본인만 표시)
- 본인이 top10 밖이어도 FE에서 본인 행 표시하려면 **모든 참가자 본인 rank/score는 PRIVATE으로** 별도 송신하거나, 페이로드에 `myRow` 필드 추가
- 100명 방, 1.5s 주기, top10 ~600B → 클라당 0.4 KB/s. STOMP/Redis 부담 한참 안

**대안**: 안 보내도 됨 — 그 경우 좌상단 보드는 셸의 `GAME_INTERMEDIATE_RANK` (라운드 끝 1회) 데이터만 표시. 게임 진행 중 정적.

---

### 3-D. `FROG_HOP_END_MINIGAME` (FE → BE) — **수신만**

`play` 60초 끝난 시점에 1회. FE의 ResultBoard가 결과 화면 표시 시작.

```json
{
  "eventType": "FROG_HOP_END_MINIGAME",
  "payload": { "score": 320 }
}
```

`score`는 `bestScore` (이번 게임 도달 최고 row × 10).

BE는 **모든 참가자 END 받으면** `FROG_HOP_FINAL_RANKING` 발송. 이후 GamePage가 `GAME_INTERMEDIATE_RANK` / `GAME_END`로 다음 단계 진입 (다른 게임 동일).

---

### 3-E. `FROG_HOP_FINAL_RANKING` (BE → PRIVATE 권장) — **필수**

FE의 result phase 결과 보드 표시용. 7초 안에 도착하면 결과 화면에 랭킹 표시.

```json
{
  "eventType": "FROG_HOP_FINAL_RANKING",
  "payload": {
    "rankings": [
      { "nickname": "alice", "rank": 1, "score": 450 },
      { "nickname": "bob",   "rank": 2, "score": 320 }
    ]
  }
}
```

FE는 `payload.rankings` 또는 `payload`가 array 형태도 흡수. 7초 내 도착 안 하면 FE 안전망이 자체적으로 onEnd 호출 (랭킹 화면은 "집계 중" 표시).

---

## 4. BE가 구현해야 할 것 — 체크리스트

### 4-1. WebSocket 핸들러 7개

다른 게임 패턴(`CarrotRaidHandler`, `BulletDodgeHandler` 등) 참고:

- [ ] `FrogHopHandler` (또는 같은 패턴) 클래스 생성
- [ ] **수신**: `FROG_HOP_READY`, `FROG_HOP_SCORE_UPDATE`, `FROG_HOP_END_MINIGAME` 핸들러
- [ ] **발송**: `FROG_HOP_START`, `FROG_HOP_RANKING_UPDATE`(권장), `FROG_HOP_FINAL_RANKING`

### 4-2. 매치 시작 흐름

- [ ] GAME_LOAD broadcast 후 모든 참가자의 `FROG_HOP_READY` 수신을 기다림 (또는 timeout)
- [ ] 모두 READY 수신 시 `FROG_HOP_START` broadcast — seed는 매 매치 다른 uint32
- [ ] `scheduledStartAt`은 START 송신 시각 + 적절한 buffer (예: +1500ms — 모든 클라가 mount 완료 후 시작 시점)
- [ ] 새로고침/재접속 시 `ROOM_RESYNC` 처리 — 진행 중 게임이면 GAME_LOAD + 게임별 START를 PRIVATE으로 재발행 (이미 다른 게임 동일 패턴, 셸이 처리)

### 4-3. 점수 집계

- [ ] `SCORE_UPDATE` 수신 시 사용자별 최신 `bestScore` 저장 (Redis sorted set 등)
- [ ] **검증**: `score = row * 10` 룰 확인 (FE 변조 방지). 어긋나면 무시 또는 보정
- [ ] 게임 동안 정상 진행자의 점수만 집계 (다른 게임의 disconnect 처리 패턴과 동일)

### 4-4. 종료 처리

- [ ] `END_MINIGAME` 수신 시 그 사용자 "제출 완료" 마킹
- [ ] **모든 참가자 종료 또는 65초 timeout** 도달 시 `FROG_HOP_FINAL_RANKING` PRIVATE 발송
- [ ] 그 후 schedule (예: 7초) 후 셸 공통 `GAME_INTERMEDIATE_RANK` 또는 `GAME_END` 트리거 — 다른 게임 동일 패턴

### 4-5. 실시간 랭킹 (선택, 권장)

- [ ] 1500ms 주기로 Redis sorted set 기반 top10 추출
- [ ] 직전 송신과 동일하면 skip
- [ ] `RANKING_UPDATE` ROOM broadcast

### 4-6. 사용자 disconnect 대응

- [ ] 다른 게임의 `*DisconnectListener` 패턴 따라 — disconnect한 사용자는 자동 "제출 완료" 처리. 라운드 진행 막지 않게.

### 4-7. (선택) 데이터 모델 확장

- 별도 DB 테이블 불필요 (점수만 Redis)
- 다른 게임처럼 종료 후 `GameResult` 같은 영속 저장 있으면 동일 패턴 적용

---

## 5. 결정성 / 멀티 동기화

- `seed`는 모든 참가자 동일 → 줄 종류·발판 위치·흐름 방향·악어 배치 모두 동일하게 생성됨 (FE의 mulberry32 + 가중치)
- 캐릭터 위치/입력/lotus fade timer는 클라 로컬 (개별 플레이)
- 점수는 클라가 계산해 BE로 송신. **BE가 권위 있는 ranking 산출** (top1~N)

---

## 6. 점수 룰 (BE 검증용)

- **`bestScore = max(highestRow) × 10`** — 그게 전부
- 사망: `score`/`row` 리셋. `bestScore`는 유지. → 한 번 도달한 row가 결과 점수
- 60초 만료 시 `bestScore`가 결과 점수
- 콤보, 작은 잎 보너스 등 옛 룰 모두 폐기

---

## 7. 안전망

- BE END 끝까지 안 와도 FE는 INFO+READY+PLAY+RESULT+8s = **약 83s 후 강제 onEnd**
- FE → BE 송신: 백그라운드 끊김 시 재연결되면 자동 flush 가능 (CARROT/BULLET 패턴 참고)
