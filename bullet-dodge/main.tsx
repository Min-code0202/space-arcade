import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BulletDodge } from './src/react/BulletDodge';
import type { BulletDodgeEvent, BulletDodgeResult } from './src/core/types';

// 개발 중 수동 테스트용 진입점.
// fe/ 통합 후에는 이 파일은 제거되고, 공통 Shell이 BulletDodge 컴포넌트를
// 직접 마운트하는 구조가 된다.

const container = document.getElementById('root');
if (!container) {
  throw new Error('root element not found');
}

function handleResult(result: BulletDodgeResult): void {
  console.log('[Bullet Dodge] 결과:', result);
}

function handleEvent(event: BulletDodgeEvent): void {
  console.log('[Bullet Dodge] 이벤트:', event);
}

createRoot(container).render(
  <StrictMode>
    <BulletDodge
      onResult={handleResult}
      onEvent={handleEvent}
      initialShowHitbox={true}
    />
  </StrictMode>,
);