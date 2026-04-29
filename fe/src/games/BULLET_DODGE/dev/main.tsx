import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BulletDodge } from '../BulletDodge';

/**
 * BULLET_DODGE 단독 실행용 dev 진입점.
 *
 * [사용법]
 *   fe/에서 `npm run dev` 켠 후
 *   http://localhost:5173/src/games/BULLET_DODGE/dev/ 접속
 *
 * [범위]
 *   - fe Shell 우회: 로그인/방 생성 안 거치고 게임만 마운트
 *   - STOMP 연결 없음 — 싱글플레이/오프라인 검증용
 *   - 결과/이벤트는 console.log
 *
 * [재시작]
 *   브라우저 새로고침 (F5) → seed가 Date.now()로 다시 잡힘
 */
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div style={{ width: '100vw', height: '100vh' }}>
      <BulletDodge
        seed={Date.now()}
        onResult={(r) => console.log('[DEV] result', r)}
        onEvent={(e) => console.log('[DEV] event', e)}
      />
    </div>
  </StrictMode>,
);
