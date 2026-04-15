package com.ssafy.be.global.response.success;

import lombok.Builder;
import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public class SuccessResponse<T> {
    private int code;
    private String message;
    private T data;

    @Builder
    private SuccessResponse(int code, String message, T data) {
        this.code=code;
        this.message=message;
        this.data = data;
    }

    public static SuccessResponse<?> ok() {
        return SuccessResponse.builder()
                .code(HttpStatus.OK.value())
                .message("요청이 성공하였습니다.")
                .build();
    }

    public static <T> SuccessResponse<T> from(T data) {
        return SuccessResponse.<T>builder()
                .code(HttpStatus.OK.value())
                .message("요청이 성공하였습니다.")
                .data(data)
                .build();
    }
}