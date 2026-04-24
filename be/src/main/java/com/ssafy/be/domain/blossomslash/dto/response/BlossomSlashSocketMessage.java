package com.ssafy.be.domain.blossomslash.dto.response;

public record BlossomSlashSocketMessage(
        String type,
        Object payload
) {
    public static BlossomSlashSocketMessage of(String type, Object payload) {
        return new BlossomSlashSocketMessage(type, payload);
    }
}
