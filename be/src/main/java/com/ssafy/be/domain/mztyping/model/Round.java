package com.ssafy.be.domain.mztyping.model;

import com.ssafy.be.domain.mztyping.entity.Sentence;
import lombok.Builder;

import java.time.LocalDateTime;
import java.time.ZoneId;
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

    /**
     * 라운드 플레이 종료 시각(epoch ms) + 유예. {@link LocalDateTime} 비교만 쓰면 제출이 수백 ms만 늦어도 전부 0점이 되므로
     * TYPING_END 스케줄과 동일한 유예(ms)를 둔다.
     */
    public boolean isWithinPlayEndPlusGrace(long submittedEpochMs, long graceMs, ZoneId zone) {
        long playEndEpochMs = startedAt.atZone(zone).toInstant().toEpochMilli()
                + (long) timeLimitSec * 1000L;
        return submittedEpochMs <= playEndEpochMs + graceMs;
    }
}
