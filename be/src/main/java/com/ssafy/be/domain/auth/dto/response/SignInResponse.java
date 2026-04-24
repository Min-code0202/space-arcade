package com.ssafy.be.domain.auth.dto.response;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Builder;

@Builder
@Schema(description = "로그인 response")
public record SignInResponse(
        @Schema(description = "닉네임", example = "길동이")
        String nickname
) {
    public static SignInResponse of(String nickname) {
        return SignInResponse.builder()
                .nickname(nickname)
                .build();
    }
}
