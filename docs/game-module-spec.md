# Game Module Interface Specification

Each mini-game is a React component mounted by the Shell. It must accept the following props and call the provided callback when done.

---

## Props

```typescript
interface Timer {
  durationSeconds: number; // total game duration
  serverNow: string;       // ISO 8601 — current server time at event delivery
  serverStartedAt: string; // ISO 8601 — when the game officially started
}

interface Player {
  nickname: string; // battle tag format e.g. "이효은#1234"
}

interface RankEntry {
  nickname: string;
  score: number;
  rank: number;
}

interface GameModuleProps {
  config: unknown;          // game-specific config from BE (varies per game)
  timer: Timer;             // use to sync game clock across all browsers (FR-018)
  players: Player[];        // all participants in the room
  myNickname: string;       // current user's nickname — use to highlight self
  liveRanking: RankEntry[]; // real-time ranking updates during the game (FR-021)
  socket: Client;           // STOMP client instance — use for game-specific real-time interaction
  onEnd: (score: number) => void; // call this when the game ends (FR-023)
}
```

---

## Rules

- **Time sync**: derive the game start time from `serverStartedAt`, not the local clock. Use `serverNow - serverStartedAt` to compute elapsed time on mount.
- **Game end**: call `onEnd(score)` exactly once when the game concludes. The Shell will send `END_MINIGAME` to the server.
- **Real-time ranking** (`liveRanking`): position on screen is fixed by Shell layout. Format and visual theme are up to each game (FR-021).
- **Config**: shape is game-specific and defined by BE. Each game is responsible for parsing it.
- **Socket**: Shell manages the connection and authentication. Games that need real-time player interaction can use the `socket` prop to subscribe to game-specific channels directly. Games that only need score comparison can ignore it.

---

## Example

```tsx
const MyGame: React.FC<GameModuleProps> = ({
  config,
  timer,
  players,
  myNickname,
  liveRanking,
  onEnd,
}) => {
  // derive start time from server clock
  const elapsed = Date.now() - new Date(timer.serverStartedAt).getTime();
  const remaining = timer.durationSeconds * 1000 - elapsed;

  // call onEnd when game concludes
  const handleGameOver = (finalScore: number) => {
    onEnd(finalScore);
  };

  return <div>...</div>;
};

export default MyGame;
```
