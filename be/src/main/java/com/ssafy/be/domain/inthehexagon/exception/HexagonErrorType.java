package com.ssafy.be.domain.inthehexagon.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
@AllArgsConstructor
public enum HexagonErrorType implements BaseErrorType {
    INVALID_MESSAGE_TYPE(HttpStatus.BAD_REQUEST, "HEXAGON_001", "Unsupported super hexagon message type."),
    INVALID_PAYLOAD(HttpStatus.BAD_REQUEST, "HEXAGON_002", "Invalid super hexagon payload."),
    PLAYER_NOT_IN_ROOM(HttpStatus.FORBIDDEN, "HEXAGON_003", "Player is not a member of the room."),
    INVALID_GAME_CONTEXT(HttpStatus.BAD_REQUEST, "HEXAGON_004", "Super hexagon is not the current game for this room.");

    private final HttpStatus status;
    private final String code;
    private final String message;
}
