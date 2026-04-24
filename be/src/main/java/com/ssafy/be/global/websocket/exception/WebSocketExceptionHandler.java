package com.ssafy.be.global.websocket.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import com.ssafy.be.global.response.error.ErrorResponse;
import com.ssafy.be.global.response.error.GlobalErrorType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.handler.annotation.SendTo;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@Slf4j
@RestControllerAdvice
@RequiredArgsConstructor
public class WebSocketExceptionHandler {
    public static final String ERROR_CHANNEL = "/queue/errors/";

    @SendTo(ERROR_CHANNEL)
    @MessageExceptionHandler(WebSocketException.class)
    protected ErrorResponse handleWebSocketException(final WebSocketException e, StompHeaderAccessor accessor) {
        BaseErrorType error = e.getErrorType();
        log.error("{} {} destination: {}", error.getMessage(), e.getMessage(), accessor.getDestination(), e);
        return ErrorResponse.from(error);
    }

    @SendTo(ERROR_CHANNEL)
    @MessageExceptionHandler(Exception.class)
    protected ErrorResponse handleException(final Exception e, StompHeaderAccessor accessor) {
        BaseErrorType error = GlobalErrorType.INTERNAL_SERVER_ERROR;
        log.error("{} {} destination: {}", error.getMessage(), e.getMessage(), accessor.getDestination(), e);
        return ErrorResponse.from(error);
    }
}