package com.ssafy.be.domain.froghop.dto.request;

import com.fasterxml.jackson.databind.JsonNode;

public record FrogHopSocketRequest(
        String type,
        JsonNode payload
) {
}
