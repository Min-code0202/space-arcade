# 🌌 프로젝트명 (미정)

> 다수의 플레이어가 실시간으로 미니게임을 경쟁하는 멀티플레이어 게임 플랫폼

---

## 서비스 컨셉

- **카훗**의 접근성 + **테트리스 99**의 경쟁감을 결합한 실시간 멀티 미니게임 서비스
- 닉네임만 입력하면 누구나 즉시 참여 가능 (회원가입 없음)
- 각 미니게임은 독립 모듈로 개발되며, 플레이어는 게임 간 전환을 **우주 차원 이동**으로 경험

---

## 게임 플로우

```
닉네임 입력
    ↓
방 목록 조회 → 방 선택 → 입장
    ↓
대기방 (실시간 인원 확인, 최소 2명 / 최대 100명)
    ↓
방장 게임 시작
    ↓
[차원 이동 애니메이션] → 게임 1 → 점수 집계
[차원 이동 애니메이션] → 게임 2 → 점수 집계
    ...
[차원 이동 애니메이션] → 게임 N → 점수 집계
    ↓
최종 합산 점수 → 순위 결과
```

- 방 생성 시 `gameCount`를 설정하여 몇 라운드를 진행할지 결정
- 각 라운드 점수가 누적되어 최종 순위 산출

---

## 기술 스택

| 영역 | 기술 |
|------|------|
| Backend | Spring Boot, WebSocket (STOMP), Redis Pub/Sub, JWT |
| Frontend Shell | React 19.2.5, Node 24 LTS (24.14.0) |
| 게임 모듈 | React (모노레포 내 import 방식) |
| 상태 관리 | Zustand (WebSocket 상태 관리) |
| Repo 구조 | 모노레포 (`/be`, `/fe`, 게임 모듈) |

---

## 아키텍처

### 모노레포 구조 (예정)

```
S14P31D104/
├── be/                  # Spring Boot 백엔드
├── fe/                  # React Shell (이 문서의 주요 대상)
│   ├── src/
│   │   ├── pages/       # 로그인, 방 목록, 대기방, 결과 화면
│   │   ├── components/  # 공통 UI 컴포넌트
│   │   ├── store/       # Zustand 스토어 (소켓, 방, 유저)
│   │   └── games/       # 게임 모듈 진입점 (import)
└── games/               # 미니게임 모듈들 (각자 개발)
    ├── dash-dash/
    ├── bubble-boom/
    └── ...
```

### 실시간 통신

- WebSocket STOMP 엔드포인트: `/ws-connect`
- 클라이언트 → 서버: `/app/*`
- 서버 → 클라이언트 (브로드캐스트): `/topic/*`, `/queue/*`
- 멀티 인스턴스 간 메시지 브로커: Redis Pub/Sub

---

## Frontend Shell 담당 범위

| 화면 | 설명 |
|------|------|
| 로그인 | 닉네임 입력 → JWT 발급 |
| 방 목록 | 현재 생성된 방 목록 조회, 방 생성 |
| 대기방 | 실시간 입장 인원 표시, 게임 시작 대기 |
| 게임 오케스트레이션 | 게임 모듈을 순서대로 마운트/언마운트 |
| 차원 이동 연출 | 게임 전환 시 우주 테마 애니메이션 (에셋 확보됨) |
| 라운드 결과 | 라운드별 점수 표시 |
| 최종 결과 | 합산 점수 기반 최종 순위 |

### 게임 모듈 인터페이스 (표준화 예정)

Shell이 각 게임 모듈을 마운트할 때 전달하는 props/콜백을 표준화해야 함.

```tsx
// 예시 (확정 전)
interface GameModuleProps {
  players: Player[];
  config: JsonNode;         // BE에서 게임별 설정 전달
  onGameEnd: (scores: Score[]) => void;
}
```

---

## Backend API 요약

| 메서드 | 경로 | 설명 |
|--------|------|------|
| POST | `/api/v1/auth/sign-in` | 닉네임으로 게스트 로그인 |
| POST | `/api/v1/auth/reissue` | JWT 재발급 |
| POST | `/api/v1/rooms` | 방 생성 |
| GET | `/api/v1/rooms` | 방 목록 조회 |
| POST | TBD | 방 입장 (닉네임 등록 + 소켓 구독) |
| POST | TBD | 게임 시작 (방장) |
| GET | `/api/v1/games/{gameId}` | 게임 정보 조회 |

---

## 게임 타입 (11종)

| Enum | 설명 |
|------|------|
| DASH_DASH | 지오메트리st |
| IN_THE_HEXAGON | 슈퍼헥사곤st |
| BUBBLE_BOOM | 풍선 터뜨리기 |
| SPEED_KEYBOARD | 엇박자 타자 |
| BULLET_DODGE | 총알 피하기 |
| WORD_MEMORY | 단어 외우기 |
| SWORD_TRAINING | 화살표 게임 |
| CARROT_RAID | 두더지 게임 |
| BOMB_DIFFUSE | 폭탄 분류 게임 |
| DRAWING | 그림 유사도 게임 |
| MZ_TYPING | MZ 타자 배틀 |

---

## Documentation

- [Functional Requirements](docs/functional-requirements.md)
- [Auth Specification](docs/auth-spec.md)
- [WebSocket Event Specification](docs/socket-spec.md)
- [Game Module Interface Specification](docs/game-module-spec.md)
- [Frontend Development Plan](docs/fe-plan.md)

---

## 개발 시 주의사항

- 게임 모듈 통합 방식은 **iframe이 아닌 React import** 방식으로 결정 (모노레포 활용) — 추후 검증 필요
- Shell은 게임 모듈의 내부 구현에 의존하지 않도록 **인터페이스 표준화 선행** 필요
- WebSocket 연결 상태는 Zustand로 전역 관리
