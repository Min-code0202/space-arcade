package com.ssafy.be.domain.bubbleboom.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Getter
@AllArgsConstructor
public enum BubbleBoomErrorType implements BaseErrorType {
    SESSION_NOT_FOUND(NOT_FOUND, "BUBBLE_BOOM_001", "풍선터뜨리기 세션 정보가 존재하지 않습니다."),
    ALREADY_SUBMITTED(CONFLICT, "BUBBLE_BOOM_002", "이미 결과를 제출한 게임입니다."),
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
