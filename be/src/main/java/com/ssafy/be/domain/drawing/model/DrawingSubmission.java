package com.ssafy.be.domain.drawing.model;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.Builder;

/**
 * 한 라운드 사용자 제출. score는 FE TF.js 추론 결과(0~100 정수, 캡됨).
 * BE는 점수 계산 책임 없이 그대로 저장 + 정렬에만 사용.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
@Builder
public record DrawingSubmission(
        long userId,
        int score
) {
    public static DrawingSubmission of(long userId, int score) {
        return DrawingSubmission.builder()
                .userId(userId)
                .score(Math.max(0, Math.min(100, score)))
                .build();
    }
}
