package com.ssafy.be.domain.plagueapothecary.dto.response;

public record PlagueApothecaryErrorPayload(
        String message,
        String code
) {
}
