package com.ssafy.be.domain.carrotraid.dto.response;

public record CarrotRaidSocketMessage(
        String type,
        Object payload
) {
    public static CarrotRaidSocketMessage of(String type, Object payload) {
        return new CarrotRaidSocketMessage(type, payload);
    }
}
