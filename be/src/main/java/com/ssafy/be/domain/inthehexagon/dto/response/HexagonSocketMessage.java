package com.ssafy.be.domain.inthehexagon.dto.response;

public record HexagonSocketMessage(
        String type,
        Object payload
) {
    public static HexagonSocketMessage of(String type, Object payload) {
        return new HexagonSocketMessage(type, payload);
    }
}
