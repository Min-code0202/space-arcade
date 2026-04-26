// 통합 플랫폼 WebSocket 이벤트 이름 — 백엔드 RoomEventType 와 1:1 매칭.
export const DASH_DASH_EVENT_TYPES = {
  READY:        'DASH_DASH_READY',
  SCORE_UPDATE: 'DASH_DASH_SCORE_UPDATE',
  END:          'DASH_DASH_END_MINIGAME',
};

export const DASH_DASH_MESSAGE_TYPES = {
  START:        'DASH_DASH_START',
  RANK_UPDATE:  'DASH_DASH_RANKING_UPDATE',
  RANK_FINAL:   'RANK_MINIGAME',
  ERROR:        'DASH_DASH_ERROR',
};
