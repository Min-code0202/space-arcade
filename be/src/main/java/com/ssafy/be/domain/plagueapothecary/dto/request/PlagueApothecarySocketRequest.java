package com.ssafy.be.domain.plagueapothecary.dto.request;

import com.fasterxml.jackson.databind.JsonNode;

public record PlagueApothecarySocketRequest(
        String type,
        JsonNode payload
) {
}
