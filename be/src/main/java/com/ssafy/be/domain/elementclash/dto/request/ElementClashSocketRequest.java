package com.ssafy.be.domain.elementclash.dto.request;

import com.fasterxml.jackson.databind.JsonNode;

public record ElementClashSocketRequest(
        String type,
        JsonNode payload
) {
}
