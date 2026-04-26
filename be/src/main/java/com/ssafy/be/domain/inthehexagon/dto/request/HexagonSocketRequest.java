package com.ssafy.be.domain.inthehexagon.dto.request;

import com.fasterxml.jackson.databind.JsonNode;

public record HexagonSocketRequest(
        String type,
        JsonNode payload
) {
}
