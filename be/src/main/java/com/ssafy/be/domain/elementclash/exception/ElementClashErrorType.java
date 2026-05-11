package com.ssafy.be.domain.elementclash.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
@AllArgsConstructor
public enum ElementClashErrorType implements BaseErrorType {
    INVALID_MESSAGE_TYPE(HttpStatus.BAD_REQUEST, "ELEMENT_CLASH_001", "Unsupported element clash message type."),
    INVALID_PAYLOAD(HttpStatus.BAD_REQUEST, "ELEMENT_CLASH_002", "Invalid element clash payload."),
    PLAYER_NOT_IN_ROOM(HttpStatus.FORBIDDEN, "ELEMENT_CLASH_003", "Player is not a member of the room."),
    INVALID_GAME_CONTEXT(HttpStatus.BAD_REQUEST, "ELEMENT_CLASH_004", "Element clash is not the current game for this room.");

    private final HttpStatus status;
    private final String code;
    private final String message;
}
