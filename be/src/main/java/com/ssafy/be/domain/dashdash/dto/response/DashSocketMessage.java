package com.ssafy.be.domain.dashdash.dto.response;

public record DashSocketMessage(
        String type,
        Object payload
) {
    public static DashSocketMessage of(String type, Object payload) {
        return new DashSocketMessage(type, payload);
    }
}
