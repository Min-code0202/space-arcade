# 포팅 매뉴얼

> Space Arcade — 실시간 멀티 미니게임 플랫폼
> 최종 갱신: 2026-05-19

---

## 1. 개발 환경

### 1.1 OS / 인프라

| 항목 | 내용 |
|------|------|
| 메인 서버 | SSAFY 제공 EC2 (Ubuntu, AMD64) — 도메인 `k14d104.p.ssafy.io` 매핑 |
| 보조 서버 (선택) | `43.203.142.18` — 2-인스턴스 LB 구성 시 사용 (메인의 Nginx upstream에 등록됨) |
| 컨테이너 런타임 | Docker / Docker Compose v2 |

### 1.2 JVM / Node 버전

| 영역 | 버전 |
|------|------|
| Backend | Java 17 (Eclipse Temurin 17, jdk-jammy 빌드 / jre-jammy 실행) |
| Backend Framework | Spring Boot 3.5.13 |
| Backend 빌드 도구 | Gradle Wrapper (`./gradlew`) — 별도 설치 불필요 |
| Frontend | Node 24 LTS (24.14.0) — `node:24-alpine` 이미지 |
| Frontend 번들러 | Vite 8.x |

### 1.3 IDE

- 제약 없음. IntelliJ IDEA / VSCode 권장.
- 빌드는 컨테이너 내부에서 수행되므로 호스트에 JDK·Node 설치 없이 배포 가능.

### 1.4 사용 도구

| 용도 | 도구 |
|------|------|
| 형상관리 | Git (GitLab — `lab.ssafy.com/s14-final/S14P31D104`) |
| 이슈/MR | GitLab Issues / Merge Request |
| 리버스 프록시 | Nginx (`nginx:alpine`) |
| TLS 인증서 | Let's Encrypt (certbot) |
| 모니터링 | Prometheus + Grafana + node-exporter (모두 컨테이너) |

### 1.5 외부 서비스 / 의존 라이브러리

| 컴포넌트 | 이미지 / 버전 | 비고 |
|---------|--------------|------|
| MySQL | `mysql:8.0` | 컨테이너, 볼륨 `mysql_data` |
| Redis | `redis:alpine` | 컨테이너, 볼륨 `redis_data` (Pub/Sub + 상태 저장) |
| Nginx | `nginx:alpine` | SSL 종단 + 정적 자원 + WebSocket 프록시 |
| Prometheus | `prom/prometheus:latest` | `:9090`, retention 7d |
| Grafana | `grafana/grafana:latest` | `:3001` (호스트), 컨테이너 내부 :3000 |
| node-exporter | `prom/node-exporter:latest` | `:9100` |

호스트 별도 설치 패키지: **없음** (Docker만 있으면 됨).

---

## 2. 환경변수

### 2.1 BE — `./be/.env` (필수)

> 컨테이너가 `env_file: ./be/.env`로 로드. 실제 운영 시크릿 값은 **별도 전달**.

```dotenv
DATABASE_HOST=mysql
DATABASE_PORT=3306
DATABASE_NAME=<DB 이름>
DATABASE_USER=<DB 유저>
DATABASE_PASSWORD=<DB 비밀번호>

REDIS_HOST=redis
REDIS_PORT=6379
#REDIS_PASSWORD=<선택>
REDIS_SSL_ENABLED=false

WAS_API=https://<배포 도메인>
CORS_ALLOWED_ORIGINS=https://<배포 도메인>

JWT_SECRET_KEY=<Base64 시크릿 키>
JWT_ACCESS_TOKEN_EXPIRATION=3600000       # 60분 (ms)
JWT_REFRESH_TOKEN_EXPIRATION=604800000    # 7일 (ms)
JWT_ISSUER=<발급자 식별자>
INSTANCE_ID=<인스턴스 식별자>
```

| Key | 설명 |
|-----|------|
| `DATABASE_HOST` | MySQL 호스트. 같은 compose 네트워크 사용 시 컨테이너명 `mysql` |
| `DATABASE_PORT` / `DATABASE_NAME` / `DATABASE_USER` / `DATABASE_PASSWORD` | MySQL 접속 정보. `DATABASE_NAME`은 컨테이너 최초 기동 시 자동 생성 |
| `REDIS_HOST` / `REDIS_PORT` | Redis 접속 정보. 컨테이너명 `redis` |
| `REDIS_PASSWORD` | 미사용 (주석 처리). 운영에서는 비밀번호 없는 내부망 Redis |
| `REDIS_SSL_ENABLED` | `false` 고정 (컨테이너 내부 통신) |
| `WAS_API` | 외부에서 접근하는 BE 베이스 URL (HTTPS) |
| `CORS_ALLOWED_ORIGINS` | CORS 허용 Origin. 콤마 구분 가능 |
| `JWT_SECRET_KEY` | JWT 서명 키 (Base64 문자열) |
| `JWT_ACCESS_TOKEN_EXPIRATION` | 액세스 토큰 만료(ms) — 60분 |
| `JWT_REFRESH_TOKEN_EXPIRATION` | 리프레시 토큰 만료(ms) — 7일 |
| `JWT_ISSUER` | JWT `iss` 클레임 |
| `INSTANCE_ID` | Grafana 메트릭 라벨용 인스턴스 식별자 (2-인스턴스 운영 시 서로 다르게) |

### 2.2 BE — docker-compose에서 주입되는 환경변수

`./be/.env`와 별도로 `docker-compose.yml`의 `environment:` 블록에서 직접 주입됨. **호스트에서 export하면 그 값이 우선**이고, 없으면 아래 기본값 적용.

| Key | 기본값 | 의미 |
|-----|-------|------|
| `SPRING_PROFILES_ACTIVE` | `prod` | 스프링 프로파일 (고정) |
| `REDIS_HOST` | `redis` | 별도 호스트(예: 보조 인스턴스)에서 메인 EC2의 Redis를 쓸 때 `export REDIS_HOST=<EC2 IP>` |
| `DATABASE_HOST` | `mysql` | 위와 동일 |
| `METRICS_SNAPSHOT_ENABLED` | `true` | 메트릭 스냅샷 스케줄러. **2-인스턴스 운영 시 한 대만 `true`** (중복 INSERT 방지) |
| `DEV_ENDPOINTS_ENABLED` | `true` | `/api/v1/dev/**` 디버깅 엔드포인트. 운영 시 `false` 권장 |

### 2.3 FE — 빌드 시점 주입 (build args)

`docker-compose.yml`의 `fe.build.args`에 박혀 있어 별도 `.env` 불필요.

```yaml
args:
  VITE_API_URL: https://k14d104.p.ssafy.io
  VITE_WS_URL: wss://k14d104.p.ssafy.io/ws-connect
```

다른 도메인으로 배포 시 위 값만 수정 → `docker compose build fe`.

---

## 3. 포트 매핑

| 서비스 | 호스트 포트 | 컨테이너 포트 | 외부 노출 |
|-------|-----------|--------------|----------|
| nginx | 80 / 443 | 80 / 443 | O |
| fe | 3000 | 80 | (Nginx 경유 권장) |
| be | 8080 | 8080 | (Nginx 경유 권장) |
| mysql | 3306 | 3306 | △ (운영에선 SG로 차단 권장) |
| redis | 6379 | 6379 | △ (운영에선 SG로 차단 권장) |
| prometheus | 9090 | 9090 | X (방화벽/SG) |
| grafana | 3001 | 3000 | △ (관리자만) |
| node-exporter | 9100 | 9100 | X (Prometheus 전용) |

---

## 4. 배포 절차

### 4.1 사전 준비

1. EC2에 Docker / Docker Compose 설치
2. 방화벽 / SG: `22, 80, 443` 인바운드 허용 (관리자 접근용 `3001`은 선택)
3. 도메인 `k14d104.p.ssafy.io` → EC2 Public IP A 레코드
4. SSL 인증서 발급 (최초 1회) — `./docker/nginx/certbot/conf`에 Let's Encrypt 인증서 위치
   ```bash
   # certbot standalone 또는 nginx-companion 사용 (운영 환경에서 1회)
   sudo certbot certonly --webroot -w ./docker/nginx/certbot/www -d k14d104.p.ssafy.io
   ```

### 4.2 클론 및 환경변수 작성

```bash
git clone https://lab.ssafy.com/s14-final/S14P31D104.git
cd S14P31D104

# BE .env 작성 (위 2.1 내용 그대로)
vim ./be/.env
```

### 4.3 빌드 & 기동

```bash
docker compose build
docker compose up -d
```

- 최초 기동 시 MySQL이 `DATABASE_NAME=spacegame` DB를 자동 생성.
- BE의 JPA가 `ddl-auto: update`로 스키마를 자동 반영.

### 4.4 정상 동작 확인

```bash
docker compose ps
docker compose logs -f be
curl -k https://k14d104.p.ssafy.io/actuator/health   # {"status":"UP"}
```

### 4.5 2-인스턴스 LB 운영 (선택)

메인 EC2의 Nginx upstream에 보조 인스턴스(`43.203.142.18:8080`)가 포함되어 있음.

보조 인스턴스에서는 메인 EC2의 MySQL/Redis를 바라보도록:

```bash
export DATABASE_HOST=<메인 EC2 Public IP>
export REDIS_HOST=<메인 EC2 Public IP>
export METRICS_SNAPSHOT_ENABLED=false   # 중복 INSERT 방지
export INSTANCE_ID=ssafy-c5a             # Grafana 라벨 분리
docker compose up -d be
```

보조 인스턴스는 `be`만 띄우고, `mysql/redis/nginx`는 메인만 운영.

---

## 5. DB 접속 정보 (운영)

| 항목 | 값 |
|------|---|
| Host | (컨테이너 내부) `mysql` / (외부) 메인 EC2 IP |
| Port | `3306` |
| Database | `./be/.env`의 `DATABASE_NAME` |
| User | `./be/.env`의 `DATABASE_USER` |
| Password | `./be/.env`의 `DATABASE_PASSWORD` (별도 전달) |
| Character Set | MySQL 8.0 기본 (`utf8mb4`) |
| Schema 관리 | JPA `ddl-auto: update` — 별도 마이그레이션 스크립트 없음 |

> 외부 노출 시 SG로 접근 IP를 제한할 것.

---

## 6. 외부 서비스 / 접속 URL

| 용도 | URL |
|------|-----|
| FE (사용자) | `https://k14d104.p.ssafy.io` |
| BE API | `https://k14d104.p.ssafy.io/api/v1/...` |
| WebSocket | `wss://k14d104.p.ssafy.io/ws-connect` |
| Swagger UI | `https://k14d104.p.ssafy.io/swagger-ui/index.html` |
| Actuator Health | `https://k14d104.p.ssafy.io/actuator/health` |
| Prometheus | `http://<EC2 IP>:9090` (외부 노출 시 SG 제한) |
| Grafana | `http://<EC2 IP>:3001` — 초기 계정 `admin / <별도 전달>` |

### 6.1 별도 가입/키 발급 필요 외부 SaaS

- **없음.** Google/카카오 OAuth, 결제, 푸시 등 외부 키 발급은 사용하지 않음.
- 닉네임 기반 게스트 로그인 + 자체 JWT 발급으로 동작.

---

## 7. 시연 시나리오

1. `https://k14d104.p.ssafy.io` 접속
2. **닉네임 입력** → JWT 발급 후 방 목록 진입
3. **방 생성** (gameCount, 최대 인원 등 설정) 또는 기존 방 입장
4. 대기방에서 **최소 2명** 모이면 방장이 게임 시작
5. 차원 이동 연출 → 미니게임 1 → 점수 집계 → ... → 라운드 N까지 진행
6. 최종 합산 점수로 순위 화면 노출
7. (관리자) Grafana(`:3001`)에서 활성 유저·게임 메트릭 확인

---

## 8. 트러블슈팅

| 증상 | 점검 항목 |
|------|----------|
| BE 기동 직후 DB 연결 실패 | MySQL 컨테이너 헬스 대기 — `docker compose logs mysql` 후 재기동 |
| WebSocket 연결 안 됨 | Nginx `proxy_set_header Upgrade`/`Connection` 헤더 확인, 443 인증서 유효성 확인 |
| CORS 에러 | `CORS_ALLOWED_ORIGINS` 값과 실제 접속 Origin 일치 여부 |
| Grafana 메트릭 누락 | `METRICS_SNAPSHOT_ENABLED` 단일 인스턴스 활성 여부, Prometheus가 BE `/actuator/prometheus` 스크레이프 가능한지 |
| dev 엔드포인트 노출 우려 | 운영 시 `export DEV_ENDPOINTS_ENABLED=false` 후 재기동 |
