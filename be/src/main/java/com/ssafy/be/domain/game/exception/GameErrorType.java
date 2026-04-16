package com.ssafy.be.domain.game.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Getter
@AllArgsConstructor
public enum GameErrorType implements BaseErrorType {
    INVALID_GAME_CONFIG(BAD_REQUEST, "GAME_001", "config JSON 형식이 올바르지 않습니다."),
    GAME_NOT_FOUND(NOT_FOUND, "GAME_002", "게임을 찾을 수 없습니다."),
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
