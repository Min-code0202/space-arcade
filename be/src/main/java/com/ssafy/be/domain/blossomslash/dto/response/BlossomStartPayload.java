package com.ssafy.be.domain.blossomslash.dto.response;

import com.ssafy.be.domain.blossomslash.model.BlossomSlashMatch;
import lombok.Builder;

@Builder
public record BlossomStartPayload(
        String matchId,
        long serverNow,
        long scheduledStartAt
) {
    public static BlossomStartPayload from(BlossomSlashMatch match) {
        // serverNow는 메시지 송신 직전 BE 현재 시각 — FE clockOffset 계산에 사용된다.
        // 이전엔 match.serverNow() (생성 시각)를 그대로 보내 재합류 시 FE가 과거 시각 기준
        // offset을 계산해 ready phase가 잘못 표시되던 버그가 있었음.
        return BlossomStartPayload.builder()
                .matchId(match.matchId())
                .serverNow(System.currentTimeMillis())
                .scheduledStartAt(match.scheduledStartAt().toEpochMilli())
                .build();
    }
}
