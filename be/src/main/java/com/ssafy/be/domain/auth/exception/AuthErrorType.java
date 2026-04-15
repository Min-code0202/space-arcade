package com.ssafy.be.domain.auth.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.HttpStatus.UNAUTHORIZED;

@Getter
@AllArgsConstructor
public enum AuthErrorType implements BaseErrorType {
    INVALID_CREDENTIALS(UNAUTHORIZED, "AUTH_001", "해당 사용자의 정보가 없거나 일치하지 않아 처리할 수 없습니다"),
    FAILED_AUTHENTICATION(UNAUTHORIZED, "AUTH_002", "인증에 실패하였습니다"),
    INVALID_ACCESS_TOKEN(UNAUTHORIZED, "AUTH_003", "잘못된 액세스 토큰입니다."),
    COOKIE_NOT_FOUND(NOT_FOUND,"AUTH_004","쿠키를 찾을 수 없습니다."),
    EXPIRED_TOKEN(UNAUTHORIZED, "AUTH_005", "만료된 토큰입니다"),
    MALFORMED_ACCESS_TOKEN(UNAUTHORIZED, "AUTH_006", "잘못된 형식의 토큰입니다"),
    UNKNOWN_TOKEN_ERROR(UNAUTHORIZED,"AUTH_007","알 수 없는 JWT 토큰 에러입니다."),
    ;

    private final HttpStatus status;
    private final String code;
    private final String message;

    @Override
    public HttpStatus getStatus() {
        return status;
    }

    @Override
    public String getCode() {
        return code;
    }

    @Override
    public String getMessage() {
        return message;
    }
}
