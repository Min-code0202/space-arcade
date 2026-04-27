import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BulletDodge } from './src/react/BulletDodge';
import { BulletDodgeShellAdapter } from './src/react/BulletDodgeShellAdapter';
import type { BulletDodgeEvent, BulletDodgeResult } from './src/core/types';

// 개발 중 수동 테스트용 진입점.
//
// 두 가지 모드 지원:
//   1. URL 쿼리로 ?roomId=xxx&token=yyy (&broker=ws://...) 주면 Shell 어댑터 모드
//      → 실제 STOMP 연결 + BULLET_DODGE_START 받아 게임 시작
//   2. 쿼리 없으면 standalone 모드
//      → Date.now() seed로 즉시 시작 (오프라인 코어 검증용)
//
// fe/ 통합 후에는 이 파일은 제거되고, 공통 Shell이 BulletDodge 또는
// BulletDodgeShellAdapter를 직접 마운트하는 구조가 된다.

const container = document.getElementById('root');
if (!container) {
  throw new Error('root element not found');
}

const params = new URLSearchParams(location.search);
const roomId = params.get('roomId');
const token = params.get('token');
const broker = params.get('broker') ?? 'ws://localhost:8080/ws-connect';

function handleResult(result: BulletDodgeResult): void {
  console.log('[Bullet Dodge] 결과:', result);
}

function handleEvent(event: BulletDodgeEvent): void {
  console.log('[Bullet Dodge] 이벤트:', event);
}

createRoot(container).render(
  <StrictMode>
    {roomId && token ? (
      <BulletDodgeShellAdapter brokerURL={broker} accessToken={token} roomId={roomId} />
    ) : (
      <BulletDodge onResult={handleResult} onEvent={handleEvent} />
    )}
  </StrictMode>,
);
