# Frontend Development Plan

**Duration:** 5 weeks | **Scope:** Shell only (game modules built independently by each member)

---

## Priority 0 — Game Module Interface Spec (Week 1, day 1–2)
> Other members are blocked until this is finalized.

- Define `GameModuleProps` interface (players, config, callbacks)
- Define score submission contract (`onGameEnd`)
- Publish spec so game module devs can start in parallel

---

## Week 1 — Project Setup + Login + Room List

- [ ] Project init: React 19, Vite, TypeScript, Zustand
- [ ] Routing (React Router)
- [ ] WebSocket client setup (STOMP over `/ws-connect`)
- [ ] Zustand stores: socket, room, user
- [ ] Login page — nickname input → `POST /api/v1/auth/sign-in` → JWT
- [ ] Room list page — `GET /api/v1/rooms`
- [ ] Room create — `POST /api/v1/rooms`

---

## Week 2 — Room Entry + Waiting Room

- [ ] Room entry — `POST TBD` (nickname register + socket subscribe)
- [ ] Subscribe to `/topic/room/{roomId}`, `/user/queue/private`, `/user/queue/errors`
- [ ] Waiting room — real-time participant sync (`ENTER_ROOM`)
- [ ] Host: game start button visible + `POST TBD` trigger
- [ ] Leave room (`LEAVE_ROOM`)
- [ ] Minimum 2 players validation before start

---

## Week 3 — Game Orchestration

- [ ] Handle `GAME_START` → transition to game flow
- [ ] Handle `GAME_LOAD` → dynamically import game module
- [ ] Handle `START_MINIGAME` → mount module, start time sync
- [ ] Time sync logic (`durationSeconds`, `serverNow`, `serverStartedAt`)
- [ ] 차원 이동 (dimension travel) animation between games
- [ ] Game module loading failure handling (disconnect / error end)

---

## Week 4 — Score & Ranking Screens

- [ ] `END_MINIGAME` send on game end
- [ ] `RANK_MINIGAME` — individual game result screen (top 10 + my rank/score)
- [ ] `GAME_INTERMEDIATE_RANK` — intermediate leaderboard (top 10 + my rank/score)
- [ ] `GAME_END` — final ranking screen (top 10 + my rank/score)
- [ ] Tie handling (shared rank)
- [ ] Medal display reflecting tie rules (Gold/Silver/Bronze)

---

## Week 5 — Integration & Polish

- [ ] End-to-end test with actual game modules
- [ ] Error & edge case handling (disconnect, rejoin, empty room)
- [ ] UI polish & responsive layout
- [ ] Performance check (100 participants ranking render)
- [ ] Bug fixes

---

## Key Risks

| Risk | Mitigation |
|------|------------|
| Game module interface mismatch | Finalize and share spec on day 1 |
| Browser clock drift | Time sync logic in Week 3 (serverNow / serverStartedAt) |
| 100-participant WebSocket load | Test early with mock data |
| TBD endpoints not ready | Mock REST calls until BE confirms paths |
