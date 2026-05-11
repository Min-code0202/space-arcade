package com.ssafy.be.domain.froghop.dto.response;

public record FrogHopSocketMessage(
        String type,
        Object payload
) {
    public static FrogHopSocketMessage of(String type, Object payload) {
        return new FrogHopSocketMessage(type, payload);
    }
}
