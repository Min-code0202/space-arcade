package com.ssafy.be.global.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.Getter;

@Getter
public class BusinessException extends RuntimeException {
    private final BaseErrorType errorType;

    public BusinessException(BaseErrorType errorType) {
        super(errorType.getMessage());
        this.errorType = errorType;
    }
}
