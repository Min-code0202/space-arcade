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

    /**
     * Prometheus scrape + LB healthcheck 용. 외부 노출 시 메트릭이 leak되므로
     * 애플리케이션 레벨 인증 대신 네트워크 레벨(SG/방화벽)에서 Prometheus 서버 IP만 허용.
     */
    public static final String[] ACTUATOR_ENDPOINTS = {
            "/actuator/health", "/actuator/health/**", "/actuator/prometheus"
    };
}
