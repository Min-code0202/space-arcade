# FROG_HOP — BE 협업 명세

게임 컨셉, 점수 룰, 페이즈, 난이도 곡선은 [기획서 참고]. 이 문서는 **BE↔FE 통신 프로토콜**만 다룬다.

다른 미니게임(`CARROT_RAID`, `BULLET_DODGE`)과 동일한 라이프사이클을 따른다. STOMP 채널/구독 규약은 동일.

---

## 채널 (다른 게임과 동일)

- BE → 모든 클라이언트: `/topic/room/{roomId}` (브로드캐스트)
- BE → 단일 클라이언트: `/user/queue/private` (개인 결과)
- 클라이언트 → BE: `/app/room/{roomId}`

모든 메시지 envelope:

```json
{ "eventType": "FROG_HOP_*", "payload": { ... } }
```

---

## 페이즈 타임라인 (총 65초)

게임 시작 절대시각 = `scheduledStartAt` (BE가 정함). 모든 클라이언트가 이 시각에 동시 진입.

| Phase    | 길이 | 용도                                 |
| -------- | ---- | ------------------------------------ |
| `info`   | 5s   | 게임 설명 오버레이                   |
| `ready`  | 3s   | 카운트다운 (3-2-1)                   |
| `play`   | 50s  | 실제 플레이                          |
| `result` | 7s   | 개인 결과 + 최종 랭킹 노출           |

FE가 `scheduledStartAt` 기준 절대시각으로 phase 전환을 자동 계산한다. BE는 phase 단위 추가 이벤트를 보낼 필요 없음 (단일 START + 단일 END_MINIGAME 흐름).

---

## 1. `FROG_HOP_START` (BE → ROOM 또는 PRIVATE)

게임 모듈 mount 직후 또는 그 이전에 1회 발송. mount 전이라면 `roomStore.consumeGameStart`가 buffer에서 꺼낸다.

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

| 필드               | 타입            | 설명                                                                 |
| ------------------ | --------------- | -------------------------------------------------------------------- |
| `matchId`          | string          | 매치 식별자                                                          |
| `serverNow`        | number / ISO    | 서버 송신 시각 (epoch ms 또는 ISO 문자열) — clock skew 측정용         |
| `scheduledStartAt` | number / ISO    | `info` phase 시작 절대시각 (epoch ms 또는 ISO 문자열)                |
| `seed`             | number (uint32) | 맵 / 흐름 / 발판 / 악어 결정용 RNG seed. 동일 매치 모든 참가자 동일.  |

> ISO 문자열도 허용 (`toEpochMs`가 둘 다 흡수). 다른 게임과 통일 권장: `epoch ms (number)`.

---

## 2. `FROG_HOP_SCORE_UPDATE` (FE → BE, 1초 throttled)

플레이 중 1초마다, 직전 송신과 다를 때만 보낸다.

```json
{
  "eventType": "FROG_HOP_SCORE_UPDATE",
  "payload": {
    "score": 120,
    "bestScore": 180,
    "combo": 7,
    "row": 18
  }
}
```

| 필드        | 타입   | 설명                                              |
| ----------- | ------ | ------------------------------------------------- |
| `score`     | number | 현재 시도 점수 (사망 시 0으로 리셋)               |
| `bestScore` | number | 이번 게임 누적 최고 점수 (=결과 점수의 진행값)    |
| `combo`     | number | 연속 전진 콤보                                    |
| `row`       | number | 현재 시도에서 도달한 최대 row (난이도 추적용)     |

BE는 이 데이터를 모아 `FROG_HOP_RANKING_UPDATE` 또는 셸의 `GAME_INTERMEDIATE_RANK`로 다시 브로드캐스트할 수 있다. 점수 권위는 BE가 보유 (FE 송신값을 신뢰하지 말고 정합성 검증 권장).

---

## 3. `FROG_HOP_RANKING_UPDATE` (BE → ROOM, optional)

기획서의 "좌측 사이드 패널 실시간 랭킹"용. 현재 FE는 셸이 제공하는 `liveRanking`(=`GAME_INTERMEDIATE_RANK` 결과)을 그대로 사용하므로, **이 이벤트는 선택**이다. 게임 내부에서만 더 자주 갱신할 거면 추가하면 됨.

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

> 보낼 거면 — 1~2초 간격 권장. 보내지 않으면 FE는 셸의 누적 랭킹만 표시.

---

## 4. `FROG_HOP_END_MINIGAME` (FE → BE)

`play` 50초가 끝난 시점 (=`result` phase 시작 시점) 1회 발송.

```json
{
  "eventType": "FROG_HOP_END_MINIGAME",
  "payload": { "score": 180 }
}
```

`score`는 `bestScore`. 사용자가 살아있는 시도 도중 50초가 만료되어도 그 시점의 bestScore까지만 인정 (기획서 룰).

BE는 모든 참가자의 END를 받으면 `FROG_HOP_FINAL_RANKING` 발송. (이후 GamePage가 `GAME_INTERMEDIATE_RANK` / `GAME_END`로 다음 단계 진입 — 다른 게임과 동일)

---

## 5. `FROG_HOP_FINAL_RANKING` (BE → PRIVATE 권장)

`result` phase의 결과 보드에서 표시.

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

FE는 `payload.rankings` 또는 배열 그대로(`payload`가 array)도 흡수한다.

도착하지 않아도 FE는 `result` 7s 이후 자동으로 `onEnd(bestScore)` 호출 → `END_MINIGAME` 셸 이벤트 진행. BE는 `result` phase가 끝나기 전(약 6s 안)에 보내주면 결과 화면에 랭킹이 함께 표시된다.

---

## 안전망

- BE END가 끝까지 안 와도 FE는 `INFO + READY + PLAY + RESULT + 8s` 후 강제로 `onEnd(bestScore)` 호출 (총 ~73s).
- 송신 측은 1초마다 `pendingPublish` 큐에서 publish — 백그라운드 끊김 시 재연결되면 자동 flush (CARROT/BULLET 패턴 재사용 검토 가능).

---

## 결정성 / 멀티 동기화

- `seed`는 모든 참가자 동일하므로 **줄 종류 / 발판 위치 / 흐름 방향 / 흐름 속도**가 동일하게 생성된다.
- 캐릭터 위치, 점프, 사망/부활은 클라이언트 로컬에서 결정 (개별 플레이).
- 점수는 클라가 계산해 BE로 송신 — BE가 권위 있는 ranking 산출.

---

## 점수 룰 (서버 검증용 요약)

- 전진(row +1): +10
- 작은 연꽃잎 도착: +5 (한 잎 1회)
- 콤보 보너스 (전진 도착 시 추가):
  - 5~9콤보: +5
  - 10~14콤보: +10
  - 15콤보+: +15
- 좌/우/뒤 이동, 5초 idle, 사망: 콤보 0 리셋
- 사망: `score`/`combo`/`highestRow` 리셋, `bestScore`는 유지
- 50s 만료: `bestScore`가 결과 점수
