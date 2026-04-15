package com.ssafy.be.domain.auth.dto.response;

import com.ssafy.be.global.auth.jwt.dto.JwtTokenDto;
import lombok.Builder;

@Builder
public record SignInResponse(
        String nickname
) {
    public static SignInResponse of(String nickname) {
        return SignInResponse.builder()
                .nickname(nickname)
                .build();
    }
}
