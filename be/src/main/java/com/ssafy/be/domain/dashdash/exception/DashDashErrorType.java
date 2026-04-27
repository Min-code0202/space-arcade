package com.ssafy.be.domain.dashdash.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
@AllArgsConstructor
public enum DashDashErrorType implements BaseErrorType {
    INVALID_MESSAGE_TYPE(HttpStatus.BAD_REQUEST, "DASH_DASH_001", "Unsupported geometry dash message type."),
    INVALID_PAYLOAD(HttpStatus.BAD_REQUEST, "DASH_DASH_002", "Invalid geometry dash payload."),
    PLAYER_NOT_IN_ROOM(HttpStatus.FORBIDDEN, "DASH_DASH_003", "Player is not a member of the room."),
    INVALID_GAME_CONTEXT(HttpStatus.BAD_REQUEST, "DASH_DASH_004", "Geometry dash is not the current game for this room.");

    private final HttpStatus status;
    private final String code;
    private final String message;
}
