# 🌌 우주오락실

> 차원을 넘나들며 **최대 100명**이 동시에 겨루는 실시간 멀티플레이 미니게임 파티 플랫폼

1. 매 라운드 무작위 미니게임 차원으로 워프
2. 16종 미니게임이 슬롯과 포탈 연출로 연속 진행
3. 누적 점수로 최종 우승자 결정

🔗 https://k14d104.p.ssafy.io

---

## 🎮 핵심 특징

- **회원가입 없음** — 닉네임 입력 즉시 JWT 게스트 세션 발급
- **100명 동시 매치** — STOMP + Redis Pub/Sub 기반 실시간 동기화
- **14종 미니게임** — 차원 포탈 연출로 라운드마다 워프
- **실시간 랭킹** — 1.5초 주기 갱신, top5 + 본인 row 항상 표시
- **누적 점수 통합** — 게임당 rank-based 변환으로 raw score 스케일 정규화
- **멀티 BE 클러스터 지원** — 로드밸런싱 환경 cross-server 메시지 라우팅
- **새로고침 안전** — 10초 grace + 자동 catch-up

---

## 🎯 게임 플로우

```
닉네임 입력 (JWT 발급)
    ↓
방 목록 조회 → 방 생성 / 입장 (최대 100명)
    ↓
방장 게임 시작
    ↓
┌─[ 슬롯 reveal ] → [ 차원 포탈 ] → 게임 1 → 결과 카드(7s) ─┐
├─[ 슬롯 reveal ] → [ 차원 포탈 ] → 게임 2 → 결과 카드(7s) ─┤
│                          ...                          │
└─[ 슬롯 reveal ] → [ 차원 포탈 ] → 게임 N → 최종 결과 화면 ─┘
```

각 라운드 점수 → 누적 → 최종 순위

---

## 🕹️ 미니게임 16종

| ENUM 값              | 이름          |
| -------------------- | ------------- |
| `DASH_DASH`          | 대쉬대쉬      |
| `IN_THE_HEXAGON`     | 인더헥사곤    |
| `PLAGUE_APOTHECARY`  | 역병 약제사   |
| `RA_FALL`            | 라 떨구기     |
| `BUBBLE_BOOM`        | 풍선터뜨리기  |
| `MIRROR_TYPING`      | 거울 타자     |
| `BULLET_DODGE`       | 총알 피하기   |
| `WORD_MEMORY`        | 단어 외우기   |
| `SPELL_CASTING`      | 마법 영창     |
| `CARROT_RAID`        | 당근을 지켜라 |
| `PLUM_BLOSSOM_SLASH` | 매화일섬      |
| `FROG_HOP`           | 개굴개굴 점핑 |
| `DRAWING`            | 그림 유사도   |
| `MZ_TYPING`          | MZ 타자 배틀  |
| `ELEMENT_CLASH`      | 원소팡        |
| `DRILL_DOWN`         | 드릴 다운     |

---

## 🛠 기술 스택

| 영역           | 기술                                                 |
| -------------- | ---------------------------------------------------- |
| Backend        | Spring Boot, WebSocket (STOMP), JWT, Spring Data JPA |
| Realtime State | Redis 7 (Pub/Sub + 매치/세션/누적점수)               |
| Persist        | MySQL 8.0 (방 로그, 게스트, 게임 메타)               |
| Frontend       | React 19, TypeScript, Vite, Zustand                  |
| Monitoring     | Prometheus + Grafana + node-exporter                 |
| Infra          | Docker Compose, Nginx (TLS 리버스 프록시)            |

---

## 📁 모노레포 구조

```
S14P31D104/
├── be/                                  # Spring Boot 백엔드
│   └── src/main/java/com/ssafy/be/
│       ├── domain/
│       │   ├── auth/                    # JWT 게스트 인증
│       │   ├── user/                    # 게스트 entity
│       │   ├── room/                    # 방/참가자/누적점수/cleanup
│       │   ├── game/                    # 게임 메타 + 라이프사이클 오케스트레이션
│       │   └── {16개 미니게임 모듈}
│       └── global/
│           ├── websocket/               # STOMP 라우팅 + cross-server publisher
│           └── infra/redis/             # Pub/Sub + connection + envelope
├── fe/                                  # React Shell + 게임 모듈
│   └── src/
│       ├── pages/                       # 로그인, 방 목록, GamePage, 결과
│       ├── games/                       # 16종 미니게임 모듈
│       ├── lib/
└──     └── store/                       # Zustand (socket, room, user)
```

---

## 🏗 아키텍처

### 실시간 통신

```
클라 → /app/room/{roomId}         (STOMP send)
서버 → /topic/room/{roomId}        BROADCAST  (Redis Pub/Sub 경유 → 모든 BE 전파)
서버 → /user/queue/private          PRIVATE    (Redis envelope으로 cross-server 라우팅)
```

### 라이브 랭킹 발송 정책 (모든 미니게임 통일)

| 항목                      | 정책                                                             |
| ------------------------- | ---------------------------------------------------------------- |
| 주기                      | **1.5초 batch broadcast**                                        |
| 채널                      | **PRIVATE per-user**                                             |
| Dedup                     | `(userId, rank, score, ...)` 튜플 snapshot, 변동 없으면 0 메시지 |
| SCORE_UPDATE              | Redis 저장만, scheduler에 위임                                   |
| END_MINIGAME / DISCONNECT | 즉시 발사                                                        |
| Finalize                  | dedup snapshot 비우고 마지막 강제 broadcast로 누락 차단          |

100명 매치 부하: `360B × 100명 = 36KB / 1.5s`

### 게임 라이프사이클

```
GameService.loadNextGame
    ↓ (+3s scheduledTask)
GameExecutor.execute(room, game, scheduledStartAt)
    ↓
handler.init(room)                     # 플레이어 엔트리 초기화 + stale state cleanup
    ↓
handler.start(room, scheduledStartAt)  # Match 생성, BROADCAST *_START
    ↓
[ 게임 진행 + 1.5s 주기 ranking tick ]
    ↓
모든 종료 (END_MINIGAME OR force-end timeout)
    ↓
finalizeMatch                          # FINAL_RANKING PRIVATE, rank-based 누적점수 가산
    ↓ (+7s 결과 카드)
GameEndedEvent → 다음 게임 OR endGame → clearRoom
```

### 동시 시작 동기화

- **절대시각 broadcast 패턴**: `GameService`가 `scheduledStartAt` (epoch ms) 단일 소스로 계산 → 모든 클라가 그 시각까지 대기 후 동시 시작
- **READY catch-up**: 늦은 mount/새로고침 사용자는 READY 송신 → BE가 PRIVATE START 재발행

### 디스커넥트 처리

```
브라우저 새로고침 / 네트워크 끊김
    ↓
SessionDisconnectEvent
    ├─ {Game}DisconnectListener → 즉시 markDisconnected
    └─ RoomDisconnectListener → 10초 grace로 leaveRoom 예약
         ↓
    재접속 (10초 내)
         ├─ leaveScheduler.cancel → 방 멤버십 유지
         ├─ ROOM_RESYNC → GAME_LOAD + *_START PRIVATE 재발행
         └─ 첫 SCORE_UPDATE → disconnected=false 자동 해제, bestScore 보존 (monotonic)
```

---

## 📡 Backend API

| Method | Path                          | 설명                     |
| ------ | ----------------------------- | ------------------------ |
| POST   | `/api/v1/auth/sign-in`        | 닉네임으로 게스트 로그인 |
| POST   | `/api/v1/auth/reissue`        | JWT 재발급               |
| GET    | `/api/v1/rooms`               | 방 목록 조회             |
| POST   | `/api/v1/rooms`               | 방 생성                  |
| POST   | `/api/v1/rooms/{roomId}/join` | 방 입장                  |
| GET    | `/api/v1/games/{gameId}`      | 게임 메타 조회           |
| GET    | `/actuator/prometheus`        | 메트릭 endpoint          |

### STOMP 이벤트

| Event                      | 방향          | 설명                             |
| -------------------------- | ------------- | -------------------------------- |
| `ROOM_SYNC`                | S→C           | 방 정보 동기화                   |
| `ROOM_JOIN` / `ROOM_LEAVE` | S→C           | 참가/퇴장 broadcast              |
| `ROOM_RESYNC`              | C→S           | 재접속 catch-up 요청             |
| `HOST_DELEGATE`            | S→C           | 방장 위임                        |
| `GAME_START`               | S→C           | 방 전체 게임 시작                |
| `GAME_LOAD`                | S→C           | 다음 게임 load                   |
| `GAME_INTERMEDIATE_RANK`   | S→C           | 게임 사이 누적 랭킹              |
| `GAME_END`                 | S→C           | 모든 게임 종료 후 최종 누적 랭킹 |
| `{GAME}_START`             | S→C           | 미니게임별 시작                  |
| `{GAME}_SCORE_UPDATE`      | C→S           | 점수 변동 보고                   |
| `{GAME}_RANKING_UPDATE`    | S→C (PRIVATE) | 라이브 랭킹                      |
| `{GAME}_END_MINIGAME`      | C→S           | 개인 종료 보고                   |
| `{GAME}_FINAL_RANKING`     | S→C (PRIVATE) | 미니게임 최종 결과               |

---

## 🎯 미니게임 도메인 모듈 표준 구조

16종 게임 모두 동일 패턴으로 구성 — 신규 게임 추가 시 일관된 책임 분리 보장.

```
{game}/
├── service/
│   ├── {Game}Handler.java          # GameHandler 인터페이스 구현
│   ├── {Game}SocketService.java    # STOMP 메시지 처리 + Redis state + finalize
│   └── {Game}SessionRegistry.java  # 세션 ↔ user 바인딩
├── handler/                         # STOMP 이벤트 핸들러 (GameEventHandler 구현)
├── listener/                        # SessionDisconnectEvent listener
├── model/                           # Match / Player record
├── repository/                      # Redis CRUD
├── dto/{request,response}/
├── exception/                       # 게임별 에러 타입
└── util/{Game}RedisKeys.java        # Redis 키 prefix 정의
```

`GameHandler` 인터페이스 (게임당 1개):

```java
GameType getType();
void init(Room room);                              // 플레이어 엔트리 초기화
void start(Room room, long scheduledStartAt);      // Match 생성 + BROADCAST *_START
void end(Room room);                               // finalizeMatch + 결과 카드 + GameEndedEvent
boolean handleResync(String roomId, Long userId);  // 새로고침/재접속 catch-up
```

---

## 📊 모니터링

| 서비스        | 포트    | 용도                                             |
| ------------- | ------- | ------------------------------------------------ |
| Prometheus    | `:9090` | BE actuator 메트릭 + node-exporter 시스템 메트릭 |
| Grafana       | `:3001` | 대시보드, 실시간 매트릭 시각화                   |
| node-exporter | `:9100` | 호스트 CPU/메모리/네트워크 메트릭                |

Health 체크: `/actuator/health`, `/actuator/prometheus`

---

## 🐳 컨테이너 구성

```
docker-compose.yml
├── nginx           :80, :443    리버스 프록시 (fe + be + TLS)
├── fe              :3000        React 정적 빌드 (nginx 서빙)
├── be              :8080        Spring Boot
├── mysql           :3306        DB
├── redis           :6379        Pub/Sub + 실시간 state
├── prometheus      :9090        메트릭 수집
├── grafana         :3001        대시보드
└── node-exporter   :9100        호스트 메트릭
```

---

## 🔧 주요 트러블슈팅

| 케이스                               | 진단                                                   | 해결                                                   |
| ------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------ |
| 다른 서버 유저에게 랭킹/결과 안 보임 | `convertAndSendToUser`가 로컬 SimpUserRegistry만 봄    | Redis Pub/Sub envelope으로 cross-server 라우팅         |
| 라이브 랭킹 점수 진동 (3↔4위)        | tiebreaker가 `lastUpdatedAt` (활성마다 갱신)           | `Instant.MAX` 통일 + `userId` tiebreaker로 결정적 정렬 |
| 최종 랭킹에 0점 / 빈 화면            | 이전 라운드 stale `finalRankingPublished=true` 잔재    | `handler.init` 에서 `cleanupRedis` 선행 호출           |
| 100명 매치 부하 spike                | 게임별 broadcast 주기 300~1000ms 혼재 + 즉시 발사 패턴 | 1.5초 + PRIVATE per-user + scheduler-only 정책 통일    |
| Prometheus TSDB corruption           | 시스템 시계 점프 추정                                  | Graceful shutdown + NTP 동기                           |
