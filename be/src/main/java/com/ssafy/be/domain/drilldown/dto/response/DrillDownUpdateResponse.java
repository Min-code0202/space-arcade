package com.ssafy.be.domain.drilldown.dto.response;

/**
 * DRILL_DOWN_UPDATE broadcast payload.
 *   /topic/room/{roomId}
 *
 * 누군가 FINISH 보고 직후 broadcast. FE는 토스트("X 굴착 종료 (123m)") + HUD 갱신.
 */
public record DrillDownUpdateResponse(
        int finishedCount,
        int totalCount,
        Long userId,
        String nickname,
        int finalDepth
) {
}
