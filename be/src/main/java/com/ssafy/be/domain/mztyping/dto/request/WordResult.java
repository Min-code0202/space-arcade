package com.ssafy.be.domain.mztyping.dto.request;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

@JsonIgnoreProperties(ignoreUnknown = true)
public record WordResult(
        @JsonProperty("original") String original,
        @JsonProperty("typed") String typed,
        @JsonProperty("elapsedMs") @JsonAlias("elapsed_ms") long elapsedMs
) {
}
