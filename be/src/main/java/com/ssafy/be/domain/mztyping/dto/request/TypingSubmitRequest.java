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
        List<WordResult> results,
        /**
         * 클라가 플레이한 라운드 번호. 생략 시 서버 Redis의 현재 라운드와 동일하게 처리.
         * 다음 라운드 START 이후에 제출이 도착하면 Redis 현재 라운드만 보고 저장하면 오분류되므로 필수에 가깝다.
         */
        @JsonProperty("roundNumber")
        @JsonAlias({"round_number"})
        Integer roundNumber
) {
    public TypingSubmitRequest {
        results = results != null ? List.copyOf(results) : List.of();
    }
}
