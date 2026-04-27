import { useEffect, useRef, useState } from 'react';
import { Client, type IFrame, type IMessage, type StompSubscription } from '@stomp/stompjs';

/**
 * 공통 envelope. 백엔드의 StompRequest/StompResponse와 모양이 같다.
 *
 * [원칙]
 *   bullet-dodge 코어(core/)는 이 타입을 모른다 — 어댑터(react/)에서만 사용.
 *   공통팀이 별도 패키지로 빼는 순간 이 정의는 그쪽에서 import하도록 교체.
 */
export interface StompEnvelope<T = unknown> {
  eventType: string;
  payload: T;
}

export interface StompShellOptions {
  brokerURL: string;
  accessToken: string;
  roomId: string;
  /** 메시지 수신 콜백. eventType에 따라 적절히 분기. */
  onMessage: (envelope: StompEnvelope) => void;
  /** 서버 에러 채널 콜백 (선택). */
  onError?: (envelope: StompEnvelope) => void;
}

export interface StompShell {
  connected: boolean;
  /** /app/room/{roomId} 로 envelope 발행. */
  send: (envelope: StompEnvelope) => void;
}

/**
 * 공통 게임 흐름 STOMP 어댑터.
 *
 * - /topic/room/{roomId} (BROADCAST): 모든 게임 진행 메시지
 * - /user/queue/private  (PRIVATE):   개인 결과/메시지
 * - /user/queue/errors   (ERROR):     에러
 *
 * 발행은 항상 /app/room/{roomId} 단일 채널 — eventType으로 BE가 디스패치.
 */
export function useStompShell(options: StompShellOptions): StompShell {
  const { brokerURL, accessToken, roomId, onMessage, onError } = options;

  const clientRef = useRef<Client | null>(null);
  const [connected, setConnected] = useState(false);

  // 콜백을 ref로 잡아 최신 함수 참조하면서도 effect 재실행 안 일으킴
  const onMessageRef = useRef(onMessage);
  const onErrorRef = useRef(onError);
  onMessageRef.current = onMessage;
  onErrorRef.current = onError;

  useEffect(() => {
    const subs: StompSubscription[] = [];

    const client = new Client({
      brokerURL,
      connectHeaders: { Authorization: `Bearer ${accessToken}` },
      reconnectDelay: 5000,
      onConnect: () => {
        setConnected(true);

        const handleMessage = (msg: IMessage) => {
          try {
            const envelope = JSON.parse(msg.body) as StompEnvelope;
            onMessageRef.current(envelope);
          } catch (e) {
            console.error('[STOMP] envelope parse 실패', e, msg.body);
          }
        };

        const handleError = (msg: IMessage) => {
          try {
            const envelope = JSON.parse(msg.body) as StompEnvelope;
            onErrorRef.current?.(envelope);
          } catch (e) {
            console.error('[STOMP] error envelope parse 실패', e, msg.body);
          }
        };

        subs.push(
          client.subscribe(`/topic/room/${roomId}`, handleMessage),
          client.subscribe('/user/queue/private', handleMessage),
          client.subscribe('/user/queue/errors', handleError),
        );
      },
      onDisconnect: () => setConnected(false),
      onStompError: (frame: IFrame) => {
        console.error('[STOMP] broker error', frame.headers, frame.body);
      },
    });

    clientRef.current = client;
    client.activate();

    return () => {
      subs.forEach((s) => {
        try { s.unsubscribe(); } catch { /* ignore */ }
      });
      client.deactivate();
      clientRef.current = null;
      setConnected(false);
    };
  }, [brokerURL, accessToken, roomId]);

  const send: StompShell['send'] = (envelope) => {
    const client = clientRef.current;
    if (!client?.connected) {
      console.warn('[STOMP] 미연결 상태에서 send 시도', envelope);
      return;
    }
    client.publish({
      destination: `/app/room/${roomId}`,
      body: JSON.stringify(envelope),
    });
  };

  return { connected, send };
}
