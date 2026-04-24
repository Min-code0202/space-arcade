package com.ssafy.be.domain.carrotraid.dto.response;

public record CarrotErrorPayload(
        String message,
        String code
) {
}
