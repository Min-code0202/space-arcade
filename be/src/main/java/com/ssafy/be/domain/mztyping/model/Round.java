package com.ssafy.be.domain.mztyping.model;

import com.ssafy.be.domain.mztyping.entity.Sentence;
import lombok.Builder;

import java.time.LocalDateTime;

@Builder
public record Round(
        int roundNumber,
        int totalRounds,
        long sentenceId,
        String sentenceContent,
        int timeLimitSec,
        LocalDateTime startedAt
) {
    public static Round of(int roundNumber, int totalRounds,Sentence sentence, LocalDateTime startedAt) {
        return Round.builder()
                .roundNumber(roundNumber)
                .totalRounds(totalRounds)
                .sentenceId(sentence.getId())
                .sentenceContent(sentence.getContent())
                .timeLimitSec(sentence.getTimeLimit())
                .startedAt(startedAt)
                .build();
    }

    public boolean isWithinTimeLimit(LocalDateTime submittedAt) {
        LocalDateTime deadline = startedAt.plusSeconds(timeLimitSec);
        return submittedAt.isBefore(deadline);
    }

    public boolean hasNextRound() {
        return roundNumber < totalRounds;
    }
}