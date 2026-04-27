// 통합 플랫폼 WebSocket 이벤트 이름 — 백엔드 RoomEventType 와 1:1 매칭.
// 클라이언트 → 서버
export const DASH_DASH_EVENT_TYPES = {
  READY:        'DASH_DASH_READY',
  SCORE_UPDATE: 'DASH_DASH_SCORE_UPDATE',
  END:          'DASH_DASH_END_MINIGAME',
};

// 서버 → 클라이언트
export const DASH_DASH_MESSAGE_TYPES = {
  START:       'DASH_DASH_START',
  RANK_UPDATE: 'DASH_DASH_RANKING_UPDATE',
};
