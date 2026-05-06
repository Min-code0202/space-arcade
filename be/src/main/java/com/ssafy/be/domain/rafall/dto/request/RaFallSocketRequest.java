package com.ssafy.be.domain.rafall.dto.request;

import com.fasterxml.jackson.databind.JsonNode;

public record RaFallSocketRequest(
        String type,
        JsonNode payload
) {
}
