package com.ssafy.be.domain.mztyping.dto.response;

import com.ssafy.be.domain.game.dto.response.TimerDto;
import com.ssafy.be.domain.mztyping.entity.Sentence;
import lombok.Builder;

import java.time.LocalDateTime;
import java.util.concurrent.ThreadLocalRandom;

@Builder
public record TypingStartResponse(
        int roundNumber,
        int totalRounds,
        String sentence,
        boolean allowPaste,
        TimerDto timer
) {
    public static TypingStartResponse of(int roundNumber, int totalRounds, Sentence sentence) {
        LocalDateTime serverNow = LocalDateTime.now();

        return TypingStartResponse.builder()
                .roundNumber(roundNumber)
                .totalRounds(totalRounds)
                .sentence(sentence.getContent())
                .allowPaste(ThreadLocalRandom.current().nextInt(5) == 0)
                .timer(TimerDto.of(sentence.getTimeLimit(), serverNow, serverNow))
                .build();
    }
}
