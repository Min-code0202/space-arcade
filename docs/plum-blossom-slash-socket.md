# 매화일섬 (plumBlossomSlash) — STOMP 명세

> 공통플랫폼 STOMP 골격(엔드포인트 / 채널 / destination / envelope)을 그대로 따름. 게임별 동작은 `BLOSSOM_*` 접두 type으로 구분.

---

## Connection

| 항목 | 값 |
| --- | --- |
| Endpoint | `ws://localhost:8080/ws-connect` |
| Protocol | STOMP v1.2 over raw WebSocket |
| 식별 (임시) | Connect URL의 query string `?nickname={닉네임}` (URL-encoded) |

> **임시 식별 방식**: 공통플랫폼 통합 전이라 JWT 대신 query string의 nickname으로 플레이어 구분. 통합 후엔 STOMP `CONNECT` 헤더의 인증 토큰 → Redis 닉네임 조회로 교체. FE는 nickname 전달만 멈추면 됨.

---

## STOMP Channels

### Subscribe (Server → Client)

| Channel | 용도 |
| --- | --- |
| `/topic/room/{roomId}` | 방 전체 broadcast (실시간 랭킹 업데이트) |
| `/user/queue/private` | 본인 전용 (최종 결과 등) |
| `/user/queue/errors` | 에러 메시지 |

### Publish (Client → Server)

| Destination | 용도 |
| --- | --- |
| `/app/room/{roomId}/action` | 모든 게임 action (envelope의 `type` 으로 분기) |

---

## Message Envelope

모든 메시지(송수신 양방향)는 다음 형태:

```json
{
  "type": "타입_문자열",
  "payload": { /* 타입별 본문 */ }
}
```

---

## 게임 Type 일람

| Type | 방향 | 채널 / Destination | 용도 |
| --- | --- | --- | --- |
| `BLOSSOM_JOIN` | C → S | `/app/room/{roomId}/action` | 게임 참가 등록 (connect 직후 1회) |
| `BLOSSOM_SCORE_UPDATE` | C → S | `/app/room/{roomId}/action` | 점수 갱신 (FE에서 1초 throttle) |
| `END_MINIGAME` | C → S | `/app/room/{roomId}/action` | 게임 종료 시 최종 점수 제출 (1회) |
| `BLOSSOM_RANKING_UPDATE` | S → C | `/topic/room/{roomId}` | 실시간 랭킹 broadcast (서버 1초 주기 권장) |
| `RANK_MINIGAME` | S → C | `/user/queue/private` | 모든 플레이어 종료 후 본인 최종 결과 (1회) |

> `END_MINIGAME` / `RANK_MINIGAME`은 공통플랫폼 표준 type이라 그대로 사용. 게임 고유 동작은 `BLOSSOM_*` 접두.

---

## Payload 명세

### 1. `BLOSSOM_JOIN` (C → S)

```json
{
  "type": "BLOSSOM_JOIN",
  "payload": {
    "nickname": "청명"
  }
}
```

> Connect 직후 첫 메시지로 송신. 같은 닉네임 중복 join은 무시 또는 idempotent 처리.

### 2. `BLOSSOM_SCORE_UPDATE` (C → S)

```json
{
  "type": "BLOSSOM_SCORE_UPDATE",
  "payload": {
    "score": 142,
    "floor": 12,
    "lastSuccessAt": 14823
  }
}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `score` | number | 현재까지 누적 점수 |
| `floor` | number | 현재 도달 층수 |
| `lastSuccessAt` | number | 마지막 성공 적층 시각 (게임 시작 0ms 기준 경과 ms, 동점자 처리용) |

> FE에서 1초 throttle. 값 변화 없으면 송신 생략.

### 3. `END_MINIGAME` (C → S)

```json
{
  "type": "END_MINIGAME",
  "payload": {
    "score": 248
  }
}
```

> 게임 종료 시 1회. 공통플랫폼이 그대로 가져갈 표준 envelope.

### 4. `BLOSSOM_RANKING_UPDATE` (S → C)

서버가 약 1초 간격으로 `/topic/room/{roomId}` 에 broadcast.

```json
{
  "type": "BLOSSOM_RANKING_UPDATE",
  "payload": {
    "participants": [
      { "nickname": "청명", "score": 248, "floor": 22, "lastSuccessAt": 18120, "rank": 1 },
      { "nickname": "백천", "score": 192, "floor": 18, "lastSuccessAt": 17260, "rank": 2 },
      { "nickname": "유설", "score": 0,   "floor": 0,  "lastSuccessAt": 0,     "rank": 3 }
    ],
    "updatedAt": "2026-04-24T14:00:00.123+09:00"
  }
}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `participants[].nickname` | string | 플레이어 식별자 |
| `participants[].score` | number | 현재 점수 |
| `participants[].floor` | number | 현재 층수 |
| `participants[].lastSuccessAt` | number | 마지막 성공 적층 시각 (ms) |
| `participants[].rank` | number | 1-based 순위 |
| `updatedAt` | string | ISO-8601 송신 시각 |

> 방에 있는 모든 플레이어 포함. 신규 join 직후엔 `score: 0, floor: 0, lastSuccessAt: 0` 으로 시작 (모두 동순위로 시작 → 1초 후 갱신되면서 자연스럽게 정렬).

### 5. `RANK_MINIGAME` (S → C)

방의 모든 플레이어가 `END_MINIGAME` 송신을 완료(또는 disconnected) 한 후 각 사용자의 `/user/queue/private` 으로 1회 송신.

```json
{
  "type": "RANK_MINIGAME",
  "payload": {
    "rank": 2,
    "score": 192,
    "participants": [
      { "nickname": "청명", "score": 248, "floor": 22, "lastSuccessAt": 18120, "rank": 1 },
      { "nickname": "백천", "score": 192, "floor": 18, "lastSuccessAt": 17260, "rank": 2 }
    ]
  }
}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `rank` | number | 본인 최종 순위 |
| `score` | number | 본인 최종 점수 |
| `participants[]` | 위와 동일 | 정렬된 전체 플레이어 |

### 6. 에러 (S → C)

`/user/queue/errors` 채널은 공통 에러 envelope 사용 (BE 측 정책 따라). FE는 받으면 그냥 로깅.

---

## 정렬 / 순위 규칙

1. **score** 내림차순
2. (동점) **floor** 내림차순
3. (동점) **lastSuccessAt** 내림차순 (더 늦게 성공한 사람 우선)

FE 클라이언트도 동일한 우선순위로 정렬하므로 BE에서도 일관되게 적용해 주세요.

---

## 게임 세션 관리 (현 단계)

- **게임 시작**: 별도 `START_MINIGAME` 송신 없음. FE 내부 60초 타이머 자체 관리. (공통플랫폼 통합 후 server clock 동기화 추가 예정)
- **방 격리**: `/topic/room/{roomId}` 단위로 랭킹 풀 분리. 단독 테스트 시엔 FE가 `?roomId=lobby` 기본값 사용.
- **플레이어 등록**: `BLOSSOM_JOIN` 수신 시 (또는 첫 `BLOSSOM_SCORE_UPDATE` 수신 시) 0점 0층으로 등록 후 다음 broadcast에 포함.
- **연결 종료**: WebSocket disconnect 시 해당 플레이어 상태 보존 정책은 BE 자유 (즉시 제거 / disconnected 표기 / 점수 유지 등).
- **재접속**: 같은 nickname 재접속 처리도 BE 정책 (FE는 항상 새 게임 시작으로 가정).

---

## 향후 공통플랫폼 통합 시 변경 포인트

| 현재 (단독) | 통합 후 |
| --- | --- |
| `?nickname=X` query string으로 식별 | STOMP `CONNECT` 헤더 인증 → Redis nickname 조회 |
| FE에서 `BLOSSOM_JOIN` 수동 송신 | 공통 `ENTER_ROOM` 흐름이 처리 |
| FE 자체 60초 타이머 | `START_MINIGAME` 이벤트로 server clock 동기화 |
| 단독 dev 서버 | 공통 `/ws-connect` BE 안에 game-specific dispatcher로 흡수 |

채널/destination/envelope은 통합 전후 동일하므로 FE 측 변경은 거의 없음.
