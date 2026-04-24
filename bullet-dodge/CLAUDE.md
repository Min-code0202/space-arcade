# bullet-dodge

실시간 멀티 미니게임 플랫폼의 총알 피하기 모듈.

## 분업 구조

- **이 폴더**: bullet-dodge 게임 자체 구현 (게임 로직, 렌더링, React 통합)
- **공통팀**: MiniGame 인터페이스, GameContext, 공통 유틸, Shell, 네트워크 레이어

## 현재 위치

- **지금**: 프로젝트 루트 `bullet-dodge/`에서 독립 개발
- **나중**: `fe/src/games/bullet-dodge/`로 이전, 공통 인터페이스에 어댑터로 연결

## 설계 원칙

### 1. 공통 의존성을 만들지 않는다
공통팀이 아직 인터페이스를 확정하지 않았으므로:
- 공통 타입/인터페이스를 우리가 미리 정의하지 않는다.
- 외부 세계와의 접점은 생성자 주입 + 콜백으로만 노출.
- 공통팀 인터페이스 확정 후 react/ 레이어에 얇은 어댑터만 추가하면 된다.

### 2. 레이어 경계
```
utils → core → render → react
```
- core/는 React, Canvas, DOM API를 직접 import하지 않는다.
- 렌더링은 render/가 전담. 게임 로직 교체 없이 렌더러 바꿀 수 있어야 한다.
- react/는 Canvas와 BulletDodgeGame을 연결하는 최소한의 래퍼.

### 3. 결정론적 시뮬레이션
- 모든 난수는 utils/SeededRandom을 경유. Math.random() 금지.
- 같은 seed + 같은 입력 시퀀스 → 항상 같은 결과.
- 공통팀이 나중에 SeededRandom을 제공하면, 우리 버전을 버리고 주입받도록 전환.

### 4. 프레임 독립
- 모든 이동/스폰은 deltaTime 기반.
- 초당 속도로 정의하고 * dt로 계산. (예: PLAYER_SPEED_PER_SEC = 300)

## 외부 세계와의 접점

BulletDodgeGame 생성자는 다음을 받는다:

```ts
interface BulletDodgeOptions {
  canvas: HTMLCanvasElement;
  seed?: number;                        // 미지정 시 Date.now()로 싱글플레이 모드
  onResult?: (result: Result) => void;  // 게임 종료 시 호출
  onEvent?: (event: Event) => void;     // 페이즈 진입 등 이벤트 방송
}
```

공통팀 인터페이스가 확정되면, 이 옵션을 래핑하는 어댑터를 react/에 추가한다.
게임 코어 코드는 수정하지 않는다.

## 로드맵

- [ ] 공용 유틸 (SeededRandom)
- [ ] 게임 엔티티 (Player, Bullet)
- [ ] 게임 시스템 (Spawn, Collision, Phase, Input)
- [ ] 게임 코어 (BulletDodgeGame)
- [ ] Canvas 렌더러
- [ ] React 컴포넌트
- [ ] 개발용 진입점 (index.html + main.tsx)
- [ ] 공통팀 인터페이스 확정 후 어댑터 추가