package com.ssafy.be.domain.auth.dto.request;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import lombok.Builder;

@Builder
@Schema(description = "로그인 request")
public record SignInRequest(
        @Schema(description = "닉네임", example = "길동이")
        @NotBlank
        String nickname
) {
}
