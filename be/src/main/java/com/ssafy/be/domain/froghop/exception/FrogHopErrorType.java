package com.ssafy.be.domain.froghop.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
@AllArgsConstructor
public enum FrogHopErrorType implements BaseErrorType {
    INVALID_MESSAGE_TYPE(HttpStatus.BAD_REQUEST, "FROG_HOP_001", "Unsupported frog hop message type."),
    INVALID_PAYLOAD(HttpStatus.BAD_REQUEST, "FROG_HOP_002", "Invalid frog hop payload."),
    PLAYER_NOT_IN_ROOM(HttpStatus.FORBIDDEN, "FROG_HOP_003", "Player is not a member of the room."),
    INVALID_GAME_CONTEXT(HttpStatus.BAD_REQUEST, "FROG_HOP_004", "Frog hop is not the current game for this room.");

    private final HttpStatus status;
    private final String code;
    private final String message;
}
