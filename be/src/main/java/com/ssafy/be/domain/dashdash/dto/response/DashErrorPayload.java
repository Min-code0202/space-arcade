package com.ssafy.be.domain.dashdash.dto.response;

public record DashErrorPayload(
        String message,
        String code
) {
}
