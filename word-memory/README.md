# @games/word-memory

단어 외우기 미니게임 모듈 (고대 유적 테마)

## 게임 규칙

- **암기 단계 (30초)**: 5×6 격자의 비석에 새겨진 30개 단어를 외움
- **입력 단계 (60초)**: 비석이 무너지고, 기억나는 단어를 양피지에 입력
- **점수**: 맞힌 단어 개수

## 설치

루트 `fe/` 디렉토리에서 workspace 설치:

```bash
npm install
```

## 독립 실행 (개발 모드)

Shell 없이 이 게임만 단독 실행:

```bash
cd games/word-memory
npm run dev
```

- 브라우저에서 `http://localhost:5173` 접속
- `?fast=1` 쿼리 붙이면 암기 단계 2초로 단축 (입력 단계 빠르게 테스트)

## Shell에서 사용

```tsx
import { WordMemoryGame } from '@games/word-memory';
import '@games/word-memory/style.css';

<WordMemoryGame
  config={{
    serverStartAt: 1729658400000, // 서버에서 내려준 시작 시각
    payload: { words: [...30개] },
  }}
  onReady={() => {}}
  onProgress={({ score }) => {}}
  onComplete={({ score, detail }) => {}}
/>
```

## 빌드

```bash
npm run build    # dist/ 에 라이브러리 번들 생성
npm run type-check
npm run lint
npm run test
```

## 공개 API

`src/index.ts`에 export된 것만 외부에서 사용 가능:

- `WordMemoryGame` (컴포넌트)
- `WordMemoryPayload` (타입)

내부 구현(`hooks/`, `utils/`, `components/`)은 캡슐화되어 있음.

## 서버 계약

서버는 게임 시작 시 다음 페이로드를 내려줘야 함:

```json
{
  "serverStartAt": 1729658400000,
  "payload": {
    "words": ["pyramid", "obelisk", "..."]
  }
}
```

- `words`: 30개 문자열. 플레이어마다 셔플된 순서 권장 (공정성)
- `serverStartAt`: 서버 기준 ms 타임스탬프. 모든 플레이어 동일값

## 디렉토리 구조

```
word-memory/
├── package.json
├── vite.config.ts          # 라이브러리 빌드 설정
├── vitest.config.ts
├── tsconfig.{app,node}.json
└── src/
    ├── index.ts            # 공개 API (여기만 export)
    ├── WordMemoryGame.tsx  # 메인 컴포넌트
    ├── WordMemoryGame.css
    ├── types.ts
    ├── hooks/
    │   ├── useWordMemoryGame.ts
    │   └── useServerSyncedTimer.ts
    ├── components/
    │   ├── HudTimer.tsx
    │   ├── MemorizeView.tsx
    │   ├── InputView.tsx
    │   └── RuinCollapseOverlay.tsx
    ├── utils/
    │   └── normalize.ts
    ├── assets/
    │   └── background_2.png
    ├── dev/                # 독립 실행용 (빌드 제외)
    │   ├── index.html
    │   └── main.tsx
    └── test/
        └── setup.ts
```