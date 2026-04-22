package com.ssafy.be.domain.carrotraid.dto.request;

import com.fasterxml.jackson.databind.JsonNode;

public record CarrotRaidSocketRequest(
        String type,
        JsonNode payload
) {
}
