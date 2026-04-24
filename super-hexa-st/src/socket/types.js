// 통합 플랫폼 WebSocket 이벤트 이름 — 백엔드 RoomEventHandler 와 1:1 매칭.
// 게임별 prefix 로 @MessageMapping 충돌 방지.
export const HEXAGON_TYPES = {
  READY:       'HEXAGON_READY',
  SCORE_UPDATE:'HEXAGON_SCORE_UPDATE',
  END:         'END_MINIGAME',
  START:       'HEXAGON_START',
  RANK_UPDATE: 'HEXAGON_RANKING_UPDATE',
  RANK_FINAL:  'RANK_MINIGAME',
  ERROR:       'HEXAGON_ERROR',
};

export const HEXAGON_EVENT_TYPES = {
  READY:        'HEXAGON_READY',
  SCORE_UPDATE: 'HEXAGON_SCORE_UPDATE',
  END:          'HEXAGON_END_MINIGAME',
};
