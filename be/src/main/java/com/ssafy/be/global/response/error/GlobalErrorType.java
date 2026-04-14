package com.ssafy.be.global.response.error;

import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;


@Getter
@RequiredArgsConstructor
public enum GlobalErrorType implements BaseErrorType {
    INTERNAL_SERVER_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "GLOBAL_001", "서버 내부 에러입니다. 관리자에게 문의하세요."),
    ARGUMENT_VALID_FAILED(HttpStatus.UNPROCESSABLE_ENTITY, "GLOBAL_002", "유효하지 않은 요청 데이터입니다."),
    NOT_FOUND_URL(HttpStatus.NOT_FOUND, "GLOBAL_003", "존재하지 않는 URL입니다."),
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
