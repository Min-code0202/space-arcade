package com.ssafy.be.domain.bulletdodge.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

import static org.springframework.http.HttpStatus.CONFLICT;

@Getter
@AllArgsConstructor
public enum BulletDodgeErrorType implements BaseErrorType {
    SESSION_ALREADY_EXISTS(CONFLICT, "BULLET_DODGE_001", "이미 진행 중인 총알 피하기 세션입니다."),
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
