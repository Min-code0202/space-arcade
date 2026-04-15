package com.ssafy.be.global.websocket.exception;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.ssafy.be.domain.auth.exception.AuthErrorType;
import com.ssafy.be.global.response.error.BaseErrorType;
import com.ssafy.be.global.response.error.ErrorResponse;
import com.ssafy.be.global.util.JsonConverter;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.MalformedJwtException;
import io.jsonwebtoken.security.SignatureException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.web.socket.messaging.StompSubProtocolErrorHandler;

import java.nio.charset.StandardCharsets;

@Slf4j
@RequiredArgsConstructor
@Configuration
public class WebSocketErrorHandler extends StompSubProtocolErrorHandler {
    private final JsonConverter jsonConverter;

    @Override
    public Message<byte[]> handleClientMessageProcessingError(Message<byte[]> clientMessage, Throwable ex) {
        if (ex instanceof MessageDeliveryException) {
            Throwable cause = ex.getCause();

            if (cause instanceof AuthenticationCredentialsNotFoundException) {
                return sendErrorMessage(AuthErrorType.FAILED_AUTHENTICATION);
            }
            if (cause instanceof ExpiredJwtException) {
                return sendErrorMessage(AuthErrorType.EXPIRED_TOKEN);
            }
            if (cause instanceof MalformedJwtException) {
                return sendErrorMessage(AuthErrorType.MALFORMED_ACCESS_TOKEN);
            }
            if (cause instanceof SignatureException) {
                return sendErrorMessage(AuthErrorType.INVALID_ACCESS_TOKEN);
            }
            if (cause instanceof JwtException) {
                return sendErrorMessage(AuthErrorType.UNKNOWN_TOKEN_ERROR);
            }
        }
        return super.handleClientMessageProcessingError(clientMessage, ex);
    }

    private Message<byte[]> sendErrorMessage(BaseErrorType errorType) {
        ErrorResponse errorResponse = ErrorResponse.from(errorType);

        StompHeaderAccessor headers = StompHeaderAccessor.create(StompCommand.ERROR);
        headers.setMessage(errorResponse.getMessage());
        headers.setLeaveMutable(true);

        String json = jsonConverter.toJson(errorResponse);

        return MessageBuilder.createMessage(json.getBytes(StandardCharsets.UTF_8), headers.getMessageHeaders());
    }
}