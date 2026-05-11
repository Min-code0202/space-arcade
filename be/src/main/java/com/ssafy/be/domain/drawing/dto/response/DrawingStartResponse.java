package com.ssafy.be.domain.drawing.dto.response;

import lombok.Builder;

/**
 * DRAWING_START: 한 라운드의 동기화 타이밍 + 키워드.
 *
 * 표준 MinigameStartCommon (matchId, serverNow, scheduledStartAt)을 포함하므로
 * FE useMinigameSync가 그대로 consume 가능.
 */
@Builder
public record DrawingStartResponse(
        String matchId,
        long serverNow,
        long scheduledStartAt,
        /** GO 이후 실제 그리기 가능 시각(epoch ms) — FE 타이머/오프셋 스냅 단일 기준. */
        long playStartsAtEpochMs,
        /** 라운드 플레이 종료 시각(epoch ms) — DRAWING_ROUND_CLOSE 타이머와 동일. */
        long playEndsAtEpochMs,
        int durationSeconds,
        int roundNumber,
        int totalRounds,
        /** 이번 라운드 키워드 — 영문 클래스 키 (FE가 KO/EMOJI 매핑). */
        String target
) {
    public static DrawingStartResponse of(
            String matchId,
            long serverNow,
            long scheduledStartAt,
            long playStartsAtEpochMs,
            long playEndsAtEpochMs,
            int durationSeconds,
            int roundNumber,
            int totalRounds,
            String target
    ) {
        return DrawingStartResponse.builder()
                .matchId(matchId)
                .serverNow(serverNow)
                .scheduledStartAt(scheduledStartAt)
                .playStartsAtEpochMs(playStartsAtEpochMs)
                .playEndsAtEpochMs(playEndsAtEpochMs)
                .durationSeconds(durationSeconds)
                .roundNumber(roundNumber)
                .totalRounds(totalRounds)
                .target(target)
                .build();
    }
}
