package com.ssafy.be.domain.plagueapothecary.dto.response;

public record PlagueApothecarySocketMessage(
        String type,
        Object payload
) {
    public static PlagueApothecarySocketMessage of(String type, Object payload) {
        return new PlagueApothecarySocketMessage(type, payload);
    }
}
