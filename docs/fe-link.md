# 프론트 연동

---

## 1. 구조

---

```jsx
STOMP GAME_START
  └─ GameStartHandler.handle()
        └─ GameService.startGame()
              └─ GameService.loadNextGame()   ← 3초 딜레이 후
                    └─ GameExecutor.execute(room, game)
                          └─ handler.init(room)
                          └─ handler.start(room)   ← 각 게임별 처리(MzTypingHandler: 라운드 진행)

[라운드 모두 끝나면]
  MzTypingHandler.end(room)
    └─ GameEndedEvent 발행

[GameService.onGameEnded() — 이벤트 리스너]
  └─ aggregateInterimResult(room)   ← 중간 랭킹 broadcast
  └─ hasNextGame() → loadNextGame() 반복
              or
       endGame(room)                ← 전체 종료, GAME_END broadcast
```

## 2. 연동

---

# WebSocket API 연동 가이드 — 공통 게임 흐름

> MZ Typing 전용 이벤트(`TYPING_*`)는 별도 문서 참조
> 
> 
> 이 문서는 **모든 미니게임에 공통**으로 적용되는 게임 진행 흐름을 다룹니다.
> 

---

## 1. 연결

| 항목 | 값 |
| --- | --- |
| 프로토콜 | STOMP over WebSocket |
| 엔드포인트 | `ws://<host>/ws-connect` |
| 환경변수 | `VITE_MINIGAME_WS_URL` |
| 인증 | STOMP CONNECT 헤더에 `Authorization: Bearer <accessToken>` |

```tsx
const client = new Client({
  brokerURL: import.meta.env.VITE_MINIGAME_WS_URL ?? "ws://localhost:8080/ws-connect",
  connectHeaders: { Authorization: `Bearer ${accessToken}` },
});
```

---

## 2. 구독 / 발행 채널

| 채널 | 방향 | 용도 |
| --- | --- | --- |
| `/topic/room/{roomId}` | 서버 → 클라이언트 (브로드캐스트) | 방 전체에 게임 상태 전달 |
| `/user/queue/private` | 서버 → 클라이언트 (개인) | 개인 결과 전달 |
| `/user/queue/errors` | 서버 → 클라이언트 | 오류 메시지 |
| `/app/room/{roomId}` | 클라이언트 → 서버 | 게임 이벤트 전송 |

---

## 3. 메시지 Envelope

### 클라이언트 → 서버

```tsx
interface StompRequest<T = unknown> {
  eventType: RoomEventType;
  payload: T;
}
```

### 서버 → 클라이언트

```tsx
interface StompResponse<T = unknown> {
  eventType: RoomEventType;
  payload: T;
}
```

---

## 4. 공통 게임 흐름 이벤트

### 전체 흐름

```
[호스트]  SEND GAME_START
             │
             ▼ /topic/room/{roomId}
          GAME_START
             │ (3초 딜레이)
             ▼
          GAME_LOAD
             │
             ▼ (미니게임 진행)
          [게임별 이벤트]
             │
             ▼
          GAME_INTERMEDIATE_RANK
             │
             ├─ (게임 더 있음) ──→ GAME_LOAD 반복
             │
             └─ (마지막 게임) ──→ GAME_END
```

---

### 4-1. GAME_START

| 항목 | 값 |
| --- | --- |
| 방향 | 호스트 → 서버 / 서버 → 전체 |
| payload | `null` |

```tsx
client.publish({
  destination: `/app/room/${roomId}`,
  body: JSON.stringify({
    eventType: "GAME_START",
    payload: null,
  }),
});
```

👉 모든 클라이언트는 화면 전환 트리거로 사용

---

### 4-2. GAME_LOAD

| 항목 | 값 |
| --- | --- |
| 방향 | 서버 → 전체 |
| 채널 | `/topic/room/{roomId}` |
| payload | `GameLoadPayload` |

```tsx
interface TimerDto {
  durationSeconds: number;
  serverNow: string;
  serverStartedAt: string;
}

interface GameLoadPayload {
  currentGameOrder: number;
  totalGameCount: number;
  gameId: number;
  gameType: GameType;
  title: string;
  description: string;
  estimatedSeconds: number;
  timer: TimerDto;
  config: string;
  author: string;
}

type GameType = "MZ_TYPING" | "CARROT_RAID";
```

---

### 4-3. GAME_INTERMEDIATE_RANK

| 항목 | 값 |
| --- | --- |
| 방향 | 서버 → 전체 |
| 채널 | `/topic/room/{roomId}` |
| payload | `RankEntry[]` |

```tsx
interface RankEntry {
  nickname: string;
  rank: number;
  score: number;
}

type InterimRankPayload = RankEntry[];
```

👉 미니게임 종료 후 중간 순위 표시

---

### 4-4. GAME_END

| 항목 | 값 |
| --- | --- |
| 방향 | 서버 → 전체 |
| 채널 | `/topic/room/{roomId}` |
| payload | `RankEntry[]` |

```tsx
type FinalRankPayload = RankEntry[];
```

👉 최종 결과 화면 표시

---

## 5. 오류 처리

```tsx
interface SocketErrorPayload {
  code: string;
  message: string;
}
```

👉 `/user/queue/errors` 구독 필요

---

## 6. 프론트 구현 상태

| 이벤트 | 상태 |
| --- | --- |
| GAME_START | 미처리 |
| GAME_LOAD | 미처리 |
| GAME_INTERMEDIATE_RANK | 미처리 |
| GAME_END | 미처리 |

---

### 추가 타입 정의

```tsx
export interface GameLoadPayload {
  currentGameOrder: number;
  totalGameCount: number;
  gameId: number;
  gameType: GameType;
  title: string;
  description: string;
  estimatedSeconds: number;
  timer: TimerDto;
  config: string;
  author: string;
}

export type GameType = "MZ_TYPING" | "CARROT_RAID";

export interface RankEntry {
  nickname: string;
  rank: number;
  score: number;
}

export type InterimRankPayload = RankEntry[];
export type FinalRankPayload = RankEntry[];
```

---

### 이벤트 처리 예시

```tsx
switch (response.eventType) {
  case "GAME_START":
    setPhase("loading");
    break;

  case "GAME_LOAD":
    setCurrentGame(response.payload as GameLoadPayload);
    setPhase("in-game");
    break;

  case "GAME_INTERMEDIATE_RANK":
    setInterimRank(response.payload as InterimRankPayload);
    setPhase("interim-rank");
    break;

  case "GAME_END":
    setFinalRank(response.payload as FinalRankPayload);
    setPhase("final-result");
    break;
}
```

---

## 7. 타이머 동기화

```tsx
function calcRemainingMs(timer: TimerDto): number {
  const serverNow = new Date(timer.serverNow).getTime();
  const startedAt = new Date(timer.serverStartedAt).getTime();
  const elapsed = serverNow - startedAt;

  return timer.durationSeconds * 1000 - elapsed;
}
```

👉 서버 시간 기준으로 타이머 동기화

## 8. 방 정보 동기화(방 입장 시 호출 필요)

### 클라이언트 → 서버 (요청)

```
destination: /app/room/{roomId}
body: { "eventType": "ROOM_SYNC", "payload": {} }
```

STOMP 연결 후 방에 들어오면 빈 payload로 이벤트만 보내면 됩니다.

---

### 서버 → 클라이언트 (응답)

```
채널: /user/queue/private
```

```json
{
  "eventType": "ROOM_SYNC",
  "payload": {
    "title": "방 제목",
    "hostNickname": "호스트닉네임",
    "gameCount": 5,
    "status": "WAITING",
    "participantCount": 3,
    "createdAt": "2026-04-27T10:00:00",
    "participantNicknames": ["닉네임A", "닉네임B", "닉네임C"]
  }
}
```

## 9. 방 입장 시 신규 참가자 정보 broadcast

### Server push

```
채널: /topic/room/{roomId}
```

```jsx
{
  "eventType": "ROOM_JOIN",
  "payload": {
    "nickname": "길동이",
    "participantCount":3 // 업데이트된 참가자수
  }
}
```