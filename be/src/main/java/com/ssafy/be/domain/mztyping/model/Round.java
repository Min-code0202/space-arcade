package com.ssafy.be.domain.mztyping.model;

import com.ssafy.be.domain.mztyping.entity.Sentence;
import lombok.Builder;

import java.time.LocalDateTime;
import java.util.List;

@Builder
public record Round(
        int roundNumber,
        int totalRounds,
        List<String> words,
        int timeLimitSec,
        LocalDateTime startedAt
) {
    public static Round of(int roundNumber, int totalRounds, Sentence sentence, LocalDateTime startedAt) {
        return of(roundNumber, totalRounds, List.of(sentence.getContent()), sentence.getTimeLimit(), startedAt);
    }

    public static Round of(int roundNumber, int totalRounds, List<String> words, int timeLimitSec, LocalDateTime startedAt) {
        return Round.builder()
                .roundNumber(roundNumber)
                .totalRounds(totalRounds)
                .words(words)
                .timeLimitSec(timeLimitSec)
                .startedAt(startedAt)
                .build();
    }

    public String joinedWords() {
        return String.join("", words);
    }

    public boolean isWithinTimeLimit(LocalDateTime submittedAt) {
        LocalDateTime deadline = startedAt.plusSeconds(timeLimitSec);
        return submittedAt.isBefore(deadline);
    }
}
