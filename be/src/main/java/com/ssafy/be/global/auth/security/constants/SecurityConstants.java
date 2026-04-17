package com.ssafy.be.global.auth.security.constants;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public final class SecurityConstants {
    public static final String[] PUBLIC_ENDPOINTS = {
            "/v3/api-docs/**", "/swagger-ui/**", "/swagger-resources/**",
            "/api/v1/auth/**", "/ws-connect/**"
    };

    public static final String[] READ_ONLY_ENDPOINTS = {
            "/api/v1/rooms/**"
    };
}
