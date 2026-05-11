package com.ssafy.be.domain.drawing.dto.response;

import lombok.Builder;

/** DRAWING_SUBMIT 응답 (PRIVATE) — 제출 확인. */
@Builder
public record DrawingSubmitResponse(
        int roundNumber,
        int score
) {
    public static DrawingSubmitResponse of(int roundNumber, int score) {
        return DrawingSubmitResponse.builder()
                .roundNumber(roundNumber)
                .score(score)
                .build();
    }
}
