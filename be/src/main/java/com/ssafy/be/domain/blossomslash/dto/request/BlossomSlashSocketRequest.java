package com.ssafy.be.domain.blossomslash.dto.request;

import com.fasterxml.jackson.databind.JsonNode;

public record BlossomSlashSocketRequest(
        String type,
        JsonNode payload
) {
}
