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
        return PlagueApothecaryStartPayload.builder()
                .matchId(match.matchId())
                .serverNow(match.serverNow().toEpochMilli())
                .scheduledStartAt(match.scheduledStartAt().toEpochMilli())
                .seed(match.seed())
                .build();
    }
}
