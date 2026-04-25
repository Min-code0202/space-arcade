package com.ssafy.be.domain.mztyping.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Getter
@AllArgsConstructor
public enum MZTypingErrorType implements BaseErrorType {
    SENTENCE_NOT_FOUND(NOT_FOUND, "MZ_TYPING_001", "타이핑 문장이 존재하지 않습니다."),
    ROUND_NOT_FOUND(NOT_FOUND, "MZ_TYPING_002", "라운드 정보가 존재하지 않습니다."),
    ALREADY_SUBMITTED(CONFLICT, "MZ_TYPING_003", "이미 제출한 라운드입니다."),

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
