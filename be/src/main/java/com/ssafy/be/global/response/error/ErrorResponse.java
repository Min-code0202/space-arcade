package com.ssafy.be.global.response.error;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Builder;
import lombok.Getter;

import java.util.Map;

@Getter
public class ErrorResponse {
    private String code;
    private String message;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Map<String, String> errors;

    @Builder
    private ErrorResponse(String code, String message, Map<String, String> errors) {
        this.code = code;
        this.message = message;
        this.errors = errors;
    }

    public static ErrorResponse from(BaseErrorType error) {
        return ErrorResponse.builder()
                .code(error.getCode())
                .message(error.getMessage())
                .build();
    }

    public static ErrorResponse from(BaseErrorType error, Map<String, String> errors) {
        return ErrorResponse.builder()
                .code(error.getCode())
                .message(error.getMessage())
                .errors(errors)
                .build();
    }
}
