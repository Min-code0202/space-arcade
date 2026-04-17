import type { GameResult } from './types/game';
import { CarrotDefenseGame, createEndMinigamePayload } from './CarrotDefenseGame';
import './App.css';

function App() {
  function handleFinish(result: GameResult) {
    const payload = createEndMinigamePayload(result);
    console.info('Minigame finished:', payload);
  }

  return <CarrotDefenseGame onFinish={handleFinish} />;
}

export default App;
