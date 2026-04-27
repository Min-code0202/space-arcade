// 통합 플랫폼 WebSocket 이벤트 이름 — 백엔드 RoomEventType 와 1:1 매칭.
// 클라이언트 → 서버
export const IN_THE_HEXAGON_EVENT_TYPES = {
  READY:        'IN_THE_HEXAGON_READY',
  SCORE_UPDATE: 'IN_THE_HEXAGON_SCORE_UPDATE',
  END:          'IN_THE_HEXAGON_END_MINIGAME',
};

// 서버 → 클라이언트
export const IN_THE_HEXAGON_MESSAGE_TYPES = {
  START:       'IN_THE_HEXAGON_START',
  RANK_UPDATE: 'IN_THE_HEXAGON_RANKING_UPDATE',
};
