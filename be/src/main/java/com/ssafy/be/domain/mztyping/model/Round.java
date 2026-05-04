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
        // isBefore는 deadline 시각과 같으면 false → 네트워크 지연·타이머 정각 제출이 전부 0점 처리되는 경우 방지
        return !submittedAt.isAfter(deadline);
    }
}
