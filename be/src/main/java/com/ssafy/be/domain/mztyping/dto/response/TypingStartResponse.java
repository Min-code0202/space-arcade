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
        int durationSeconds,
        int roundNumber,
        int totalRounds,
        List<String> words
) {
    public static TypingStartResponse of(
            String matchId,
            long serverNow,
            long scheduledStartAt,
            int durationSeconds,
            int roundNumber,
            int totalRounds,
            List<String> words
    ) {
        return TypingStartResponse.builder()
                .matchId(matchId)
                .serverNow(serverNow)
                .scheduledStartAt(scheduledStartAt)
                .durationSeconds(durationSeconds)
                .roundNumber(roundNumber)
                .totalRounds(totalRounds)
                .words(List.copyOf(words))
                .build();
    }
}
