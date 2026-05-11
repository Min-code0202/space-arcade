package com.ssafy.be.domain.rafall.dto.response;

public record RaFallSocketMessage(
        String type,
        Object payload
) {
    public static RaFallSocketMessage of(String type, Object payload) {
        return new RaFallSocketMessage(type, payload);
    }
}
