package com.ssafy.be.domain.drilldown.dto.response;

/**
 * DRILL_DOWN_START broadcast payload.
 *   /topic/room/{roomId}
 *
 * 모든 참가자가 같은 seed로 동일한 맵을 생성. FE는 serverStartAt 기준으로 시퀀스 동기화.
 */
public record DrillDownStartResponse(
        String matchId,
        long serverNow,
        long scheduledStartAt,
        long seed,
        int gameDurationSec
) {
}
