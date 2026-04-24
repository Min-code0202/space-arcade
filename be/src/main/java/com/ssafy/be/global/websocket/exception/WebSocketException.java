package com.ssafy.be.global.websocket.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;

@Getter
@AllArgsConstructor
public class WebSocketException extends RuntimeException {
    private final BaseErrorType errorType;
}
