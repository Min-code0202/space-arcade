package com.ssafy.be.domain.mztyping.dto.request;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Builder;

import java.util.List;

@Builder
@JsonIgnoreProperties(ignoreUnknown = true)
public record TypingSubmitRequest(
        int score,
        double accuracy,
        long elapsedMs,
        int combo,
        /** 클라 HUD(맞힌 키 누적) 및 단어 스냅샷과 정합되는 맞춤 글자 수. */
        @JsonProperty("correctCharCount")
        @JsonAlias({"correct_char_count"})
        int correctCharCount,
        /** 완전 일치 단어 수(Words HUD / 랭킹). */
        @JsonProperty("matchedWordCount")
        @JsonAlias({"matched_word_count"})
        int matchedWordCount,
        List<WordResult> results
) {
    public TypingSubmitRequest {
        results = results != null ? List.copyOf(results) : List.of();
    }
}
