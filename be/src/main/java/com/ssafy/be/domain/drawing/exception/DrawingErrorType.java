package com.ssafy.be.domain.drawing.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Getter
@AllArgsConstructor
public enum DrawingErrorType implements BaseErrorType {
    ROUND_NOT_FOUND(NOT_FOUND, "DRAWING_001", "라운드 정보가 존재하지 않습니다."),
    ALREADY_SUBMITTED(CONFLICT, "DRAWING_002", "이미 제출한 라운드입니다."),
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
