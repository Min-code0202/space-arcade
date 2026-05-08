package com.ssafy.be.domain.plagueapothecary.dto.response;

import com.ssafy.be.domain.plagueapothecary.model.PlagueApothecaryMatch;
import lombok.Builder;

@Builder
public record PlagueApothecaryStartPayload(
        String matchId,
        long serverNow,
        long scheduledStartAt,
        long seed
) {
    public static PlagueApothecaryStartPayload from(PlagueApothecaryMatch match) {
        // serverNow는 송신 직전 현재 시각 — FE clockOffset 계산용. match 생성 시점 사용 시
        // 재합류에서 FE가 과거 시각 기준 offset을 계산해 ready phase 잘못 표시.
        return PlagueApothecaryStartPayload.builder()
                .matchId(match.matchId())
                .serverNow(System.currentTimeMillis())
                .scheduledStartAt(match.scheduledStartAt().toEpochMilli())
                .seed(match.seed())
                .build();
    }
}
