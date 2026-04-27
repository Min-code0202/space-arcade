package com.ssafy.be.domain.mirrortyping.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Getter
@AllArgsConstructor
public enum MirrorTypingErrorType implements BaseErrorType {
    SESSION_NOT_FOUND(NOT_FOUND, "MIRROR_TYPING_001", "거울타자 세션 정보가 존재하지 않습니다."),
    ALREADY_SUBMITTED(CONFLICT, "MIRROR_TYPING_002", "이미 결과를 제출한 게임입니다."),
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
