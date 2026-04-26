// 통합 플랫폼 WebSocket 이벤트 이름 — 백엔드 RoomEventHandler 와 1:1 매칭.
// 게임별 prefix 로 @MessageMapping 충돌 방지.
export const GEOMETRY_TYPES = {
  READY:       'GEOMETRY_READY',
  SCORE_UPDATE:'GEOMETRY_SCORE_UPDATE',
  END:         'END_MINIGAME',
  START:       'GEOMETRY_START',
  RANK_UPDATE: 'GEOMETRY_RANKING_UPDATE',
  RANK_FINAL:  'RANK_MINIGAME',
  ERROR:       'GEOMETRY_ERROR',
};

export const GEOMETRY_EVENT_TYPES = {
  READY:        'GEOMETRY_READY',
  SCORE_UPDATE: 'GEOMETRY_SCORE_UPDATE',
  END:          'GEOMETRY_END_MINIGAME',
};
