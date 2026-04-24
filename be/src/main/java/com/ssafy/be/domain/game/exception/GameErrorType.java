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
    GAME_NOT_FOUND(NOT_FOUND, "GAME_001", "게임을 찾을 수 없습니다."),
    INVALID_GAME_EVENT_TYPE(NOT_FOUND, "GAME_002", "현재 진행중인 게임에 포함되지 않는 이벤트 타입입니다."),
    NOT_SUPPORTED_GAME_TYPE(NOT_FOUND, "GAME_003", "지원하지 않는 게임 타입입니다."),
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
