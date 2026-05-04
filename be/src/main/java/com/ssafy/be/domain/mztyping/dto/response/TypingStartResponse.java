package com.ssafy.be.domain.mztyping.dto.response;

import lombok.Builder;

import java.util.List;

/**
 * TYPING_START: 동기화용 epoch 필드(HEAD) + 라운드 단어 목록(배치 DTO).
 */
@Builder
public record TypingStartResponse(
        String matchId,
        long serverNow,
        long scheduledStartAt,
        /** GO 이후 실제 타이핑 가능 시각(epoch ms) — FE 타이머·오프셋 스냅 단일 기준. */
        long playStartsAtEpochMs,
        /** 라운드 플레이 종료 시각(epoch ms) — TYPING_END 타이머와 동일. */
        long playEndsAtEpochMs,
        int durationSeconds,
        int roundNumber,
        int totalRounds,
        List<String> words
) {
    public static TypingStartResponse of(
            String matchId,
            long serverNow,
            long scheduledStartAt,
            long playStartsAtEpochMs,
            long playEndsAtEpochMs,
            int durationSeconds,
            int roundNumber,
            int totalRounds,
            List<String> words
    ) {
        return TypingStartResponse.builder()
                .matchId(matchId)
                .serverNow(serverNow)
                .scheduledStartAt(scheduledStartAt)
                .playStartsAtEpochMs(playStartsAtEpochMs)
                .playEndsAtEpochMs(playEndsAtEpochMs)
                .durationSeconds(durationSeconds)
                .roundNumber(roundNumber)
                .totalRounds(totalRounds)
                .words(List.copyOf(words))
                .build();
    }
}
