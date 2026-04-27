import { useEffect, useRef, useState } from 'react';
import { Client, type IFrame, type IMessage, type StompSubscription } from '@stomp/stompjs';

/**
 * 공통 envelope. 백엔드의 StompRequest/StompResponse와 모양 동일.
 *
 * 이 hook은 dev 검증용. 추후 fe/ Shell 통합 시에는 Shell이 제공하는 socket을 prop으로
 * 받아쓰는 구조가 자연스러워서, 이 파일은 src/dev/에 두어 라이브러리 빌드에서 제외.
 */
export interface StompEnvelope<T = unknown> {
  eventType: string;
  payload: T;
}

export interface StompShellOptions {
  brokerURL: string;
  accessToken: string;
  roomId: string;
  onMessage: (envelope: StompEnvelope) => void;
  onError?: (envelope: StompEnvelope) => void;
}

export interface StompShell {
  connected: boolean;
  send: (envelope: StompEnvelope) => void;
}

export function useStompShell(options: StompShellOptions): StompShell {
  const { brokerURL, accessToken, roomId, onMessage, onError } = options;

  const clientRef = useRef<Client | null>(null);
  const [connected, setConnected] = useState(false);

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
