package com.ssafy.be.domain.auth.dto.response;

import com.ssafy.be.global.auth.jwt.dto.JwtTokenDto;
import lombok.Builder;

@Builder
public record SignInDto(
        String nickname,
        JwtTokenDto jwtTokenDto
) {
    public static SignInDto of(String nickname, JwtTokenDto jwtTokenDto) {
        return SignInDto.builder()
                .nickname(nickname)
                .jwtTokenDto(jwtTokenDto)
                .build();
    }
}
