package com.ssafy.be.domain.mztyping.dto.response;

import com.ssafy.be.domain.game.dto.response.TimerDto;
import com.ssafy.be.domain.mztyping.entity.Sentence;
import lombok.Builder;

import java.util.concurrent.ThreadLocalRandom;

@Builder
public record TypingStartResponse(
        int roundNumber,
        int totalRounds,
        long sentenceId,
        String sentence,
        boolean allowPaste,
        TimerDto timer
) {
    public static TypingStartResponse of(int roundNumber, int totalRounds, Sentence sentence, TimerDto timerDto) {
        return TypingStartResponse.builder()
                .roundNumber(roundNumber)
                .totalRounds(totalRounds)
                .sentenceId(sentence.getId())
                .sentence(sentence.getContent())
                .allowPaste(ThreadLocalRandom.current().nextInt(5) == 0) // 5번 중 1번 랜덤
                .timer(timerDto)
                .build();
    }
}