# WebSocket Event Specification

## Connection

| Item | Value |
|------|-------|
| Endpoint | `/ws-connect` |
| Send | `/app/room/{roomId}` |

### Subscribe Channels

| Channel | Description |
|---------|-------------|
| `/topic/room/{roomId}` | Broadcast (all participants) |
| `/user/queue/private` | Private (current user only) |
| `/user/queue/errors` | Error messages |

---

All events follow the structure: `{ "eventType": string, "payload": object | null }`

---

## Room

### ENTER_ROOM
> Server → Client | Sync room state on entry

```json
{
  "eventType": "ENTER_ROOM",
  "payload": {
    "roomId": "123",
    "title": "드루와",
    "gameCount": 3,
    "participants": [
      { "nickname": "이효은#123" }
    ]
  }
}
```

---

### LEAVE_ROOM
> Client → Server | Leave the room

```json
{
  "eventType": "LEAVE_ROOM",
  "payload": {
    "roomId": "123"
  }
}
```

---

### GAME_START
> Server → Client (broadcast) | Trigger full game start

```json
{
  "eventType": "GAME_START",
  "payload": null
}
```

---

### GAME_END
> Server → Client | Final ranking after all games end

```json
{
  "eventType": "GAME_END",
  "payload": {
    "title": "드루와",
    "rank": 1,
    "score": 5100,
    "participants": [
      {
        "nickname": "이효은#123",
        "score": 5100,
        "rank": 1
      }
    ]
  }
}
```

> `participants`: top 10 only. `rank` / `score` at root = current user's result.

---

## Mini-game

### GAME_LOAD
> Client → Server | Request random game load (TBD)

```json
{
  "eventType": "GAME_LOAD",
  "payload": {
    "roomId": "123"
  }
}
```

> Server → Client

```json
{
  "eventType": "GAME_LOAD",
  "payload": {
    "gameId": "123",
    "version": null
  }
}
```

---

### START_MINIGAME
> Server → Client | Start mini-game with time sync

```json
{
  "eventType": "START_MINIGAME",
  "payload": {
    "timer": {
      "durationSeconds": 30,
      "serverNow": "2026-03-09T14:00:00.123+09:00",
      "serverStartedAt": "2026-03-09T14:00:00.123+09:00"
    }
  }
}
```

> `durationSeconds`: game duration in seconds. `serverNow` / `serverStartedAt`: used to compensate for browser clock drift.

---

### END_MINIGAME
> Client → Server | Submit score when mini-game ends

```json
{
  "eventType": "END_MINIGAME",
  "payload": {
    "score": 60
  }
}
```

---

### RANK_MINIGAME
> Server → Client | Individual game result after mini-game ends

```json
{
  "eventType": "RANK_MINIGAME",
  "payload": {
    "rank": 1,
    "score": 60,
    "participants": [
      {
        "nickname": "이효은#123",
        "rank": 1,
        "score": 60
      }
    ]
  }
}
```

> `participants`: top 10 only. `rank` / `score` at root = current user's result.

---

## Leaderboard

### GAME_INTERMEDIATE_RANK
> Server → Client | Cumulative leaderboard between mini-games

```json
{
  "eventType": "GAME_INTERMEDIATE_RANK",
  "payload": {
    "rank": 1,
    "score": 5100,
    "participants": [
      {
        "nickname": "이효은#123",
        "score": 5100,
        "rank": 1
      }
    ]
  }
}
```

> `participants`: top 10 only. `rank` / `score` at root = current user's result.
