package com.ssafy.be.domain.dashdash.dto.request;

import com.fasterxml.jackson.databind.JsonNode;

public record DashSocketRequest(
        String type,
        JsonNode payload
) {
}
