package com.ssafy.be.domain.elementclash.dto.response;

public record ElementClashSocketMessage(
        String type,
        Object payload
) {
    public static ElementClashSocketMessage of(String type, Object payload) {
        return new ElementClashSocketMessage(type, payload);
    }
}
