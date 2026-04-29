package com.ssafy.be.domain.mztyping.dto.response;

import com.ssafy.be.domain.mztyping.entity.Sentence;
import lombok.Builder;

import java.util.concurrent.ThreadLocalRandom;

@Builder
public record TypingStartResponse(
        String matchId,
        long serverNow,
        long scheduledStartAt,
        int durationSeconds,
        int roundNumber,
        int totalRounds,
        long sentenceId,
        String sentence,
        boolean allowPaste
) {
    public static TypingStartResponse of(
            String matchId,
            long serverNow,
            long scheduledStartAt,
            int roundNumber,
            int totalRounds,
            Sentence sentence
    ) {
        return TypingStartResponse.builder()
                .matchId(matchId)
                .serverNow(serverNow)
                .scheduledStartAt(scheduledStartAt)
                .durationSeconds(sentence.getTimeLimit())
                .roundNumber(roundNumber)
                .totalRounds(totalRounds)
                .sentenceId(sentence.getId())
                .sentence(sentence.getContent())
                .allowPaste(ThreadLocalRandom.current().nextInt(5) == 0) // 5번 중 1번 랜덤
                .build();
    }
}
