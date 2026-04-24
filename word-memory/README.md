# @games/word-memory

단어 외우기 미니게임 모듈 (고대 유적 테마).

## 게임 규칙

- **암기 단계 (30초)**: 5×6 격자의 비석에 새겨진 30개 단어를 외움
- **입력 단계 (60초)**: 비석이 무너지고, 기억나는 단어를 양피지에 입력
- **점수**: 맞힌 단어 개수 (공동 순위는 건너뛰기 방식)

## 설치

루트 `fe/`에서 (workspace 사용 시):
```bash
npm install
```

또는 패키지로 직접:
```bash
npm install @games/word-memory
```

## 독립 실행 (개발 모드)

Shell 없이 이 게임만 단독 실행:
```bash
npm run dev
```
- 기본 포트 5173
- `?fast=1` 쿼리: 암기 단계 2초로 단축 (입력 단계 빠르게 테스트)

빌드된 결과를 외부 호스트에서 확인:
```bash
npm run preview -- --host    # 포트 4173
```

## 빌드

```bash
npm run build       # dist/ 에 라이브러리 번들 + 단일 d.ts 생성
npm run type-check
npm run lint
npm run test
```

산출물:
- `dist/index.js` — ES 모듈 단일 번들 (React는 external)
- `dist/index.d.ts` — 단일 타입 선언 파일 (api-extractor 롤업)
- `dist/style.css` — 단일 스타일시트

---

## Shell에서 사용하기

### 가장 단순한 형태

```tsx
import { WordMemoryGame } from '@games/word-memory';
import '@games/word-memory/style.css';

<WordMemoryGame
  config={{
    serverStartAt: 1729658400000,
    payload: { words: [/* 30개 단어 */] },
  }}
  onReady={() => {}}
  onProgress={({ score }) => {}}
  onComplete={({ score, detail }) => {}}
/>
```

### 권장: 2단계 마운트 (LOAD → START)

서버가 라운드 시작 전에 `LOAD_MINIGAME` 신호로 다음 게임을 알려주는 구조라면, 이 컴포넌트를 **빈 config로 미리 마운트**해서 다이나믹 임포트 비용과 에셋 로드를 미리 흡수할 수 있어요.

```tsx
const [gameConfig, setGameConfig] = useState<{
  payload?: { words?: string[] };
  serverStartAt?: number;
}>({});

// 1단계: LOAD_MINIGAME 수신 시 빈 config로 마운트
//   → LoadingView 표시, 배경 이미지 프리로드
useEffect(() => {
  socket.subscribe('/topic/round/LOAD', () => {
    setMountedGame('WORD_MEMORY');  // 컴포넌트 마운트 트리거
  });
}, []);

// 2단계: START_MINIGAME 수신 시 실제 게임 데이터 주입
useEffect(() => {
  socket.subscribe('/user/queue/word-memory/start', (msg) => {
    const { serverStartAt, words } = JSON.parse(msg.body);
    setGameConfig({ serverStartAt, payload: { words } });
  });
}, []);

return (
  <WordMemoryGame
    config={gameConfig}
    onReady={() => sendReadySignal()}      // Shell이 START 신호 보내도 되는 시점
    onProgress={({ score }) => updateLeaderboard(score)}
    onComplete={({ score, detail }) => sendFinalScore(score)}
  />
);
```

### Props 계약

```ts
interface WordMemoryGameProps {
  config: {
    payload?: { words?: string[] };  // 30개 권장. 없으면 LoadingView
    serverStartAt?: number;          // 서버 기준 ms 타임스탬프
  };
  onReady: () => void;                                 // 배경 이미지 로드 완료 시 1회
  onProgress: (p: { score: number }) => void;          // 정답 시 throttle(200ms)
  onComplete: (r: { score: number; detail: string }) => void;  // 90초 경과 시 1회
}
```

| Prop | 호출 시점 | 보장 |
|---|---|---|
| `onReady` | 배경 이미지 로드 완료 | 정확히 1회 |
| `onProgress` | 정답 추가될 때 | 200ms throttle (trailing edge 보장) |
| `onComplete` | 입력 단계 끝(90s) | 정확히 1회, 절대 중복 X |

### 타이밍 동작

- `serverStartAt`을 기준으로 `useServerSyncedTimer`(RAF)가 단계 진행
- 미래 시각이면 자동 대기 → 카운트다운 효과 자연스러움
- 백그라운드 탭 throttling 영향 없음 (`performance.now()` 기반)

## 공개 API

`src/index.ts` export만 외부 사용 가능:
- `WordMemoryGame` — 메인 컴포넌트
- `WordMemoryPayload` — `{ words: string[] }` 타입

내부 구현(`hooks/`, `utils/`, `components/`)은 캡슐화 — 직접 import 금지.

## 서버 계약 (BE → FE 페이로드 형태)

```json
{
  "serverStartAt": 1729658400000,
  "payload": {
    "words": ["사과", "바나나", "..."]
  }
}
```

- `words`: 정확히 30개 문자열 (개수는 `WordMemoryConfig.wordCount`로 조정 가능)
- 단어는 **플레이어마다 다른 순서**로 셔플되어 내려와야 함 (옆자리 컨닝 차단)
- 정규화 규칙: `raw.trim().toLowerCase()` — BE의 `WordMemoryValidator.normalize()`와 동일

## 디렉토리 구조

```
word-memory/
├── package.json
├── vite.config.ts            # 라이브러리 빌드 (root는 dev 시에만 src/dev)
├── vitest.config.ts
├── tsconfig.{app,node}.json
├── README.md
└── src/
    ├── index.ts              # 공개 API (여기만 export)
    ├── vite-env.d.ts         # CSS/이미지 모듈 타입
    ├── WordMemoryGame.tsx    # wrapper: LOAD/START 분기
    ├── WordMemoryGame.css
    ├── types.ts              # GamePhase, InputFeedback, 상수
    ├── hooks/
    │   ├── useWordMemoryGame.ts     # 게임 상태 머신
    │   ├── useServerSyncedTimer.ts  # RAF 기반 타이머
    │   └── useAssetPreload.ts       # 배경 이미지 프리로드 + onReady 발화
    ├── components/
    │   ├── ActiveGame.tsx           # 실제 게임 진행 화면
    │   ├── LoadingView.tsx          # LOAD 단계 (단어 도착 대기)
    │   ├── HudTimer.tsx
    │   ├── MemorizeView.tsx
    │   ├── InputView.tsx
    │   └── RuinCollapseOverlay.tsx
    ├── utils/
    │   └── normalize.ts             # BE와 동일 정규화 규칙
    ├── assets/
    │   └── ruin-background.png
    ├── dev/                  # 독립 실행 (빌드 제외)
    │   ├── index.html
    │   ├── main.tsx          # MOCK_WORDS 30개로 단독 실행
    │   └── vite-env.d.ts
    └── test/
        └── setup.ts
```

## 알려진 제약

- 단어 개수는 30개 가정으로 CSS grid가 5×6 고정
- `WordMemoryPayload`만 타입으로 export — `GamePhase`, `InputFeedback`은 내부 전용
- React 인스턴스 단일성: 반드시 Shell의 React를 사용 (peerDependency)
