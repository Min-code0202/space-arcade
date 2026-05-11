package com.ssafy.be.domain.drawing.dto.response;

import lombok.Builder;

/**
 * 그리기 시간 종료 신호 — 수신 즉시 클라가 DRAWING_SUBMIT publish.
 * 서버는 그 후 ROUND_END_SUBMIT_GRACE_MS 대기 후 DRAWING_ROUND_RANK broadcast.
 */
@Builder
public record DrawingRoundCloseBroadcast(
        int roundNumber,
        long playEndsAtEpochMs
) {
    public static DrawingRoundCloseBroadcast of(int roundNumber, long playEndsAtEpochMs) {
        return DrawingRoundCloseBroadcast.builder()
                .roundNumber(roundNumber)
                .playEndsAtEpochMs(playEndsAtEpochMs)
                .build();
    }
}
