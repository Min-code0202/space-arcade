package com.ssafy.be.domain.carrotraid.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
@AllArgsConstructor
public enum CarrotRaidErrorType implements BaseErrorType {
    INVALID_MESSAGE_TYPE(HttpStatus.BAD_REQUEST, "CARROT_RAID_001", "Unsupported carrot raid message type."),
    INVALID_PAYLOAD(HttpStatus.BAD_REQUEST, "CARROT_RAID_002", "Invalid carrot raid payload."),
    PLAYER_NOT_IN_ROOM(HttpStatus.FORBIDDEN, "CARROT_RAID_003", "Player is not a member of the room."),
    INVALID_GAME_CONTEXT(HttpStatus.BAD_REQUEST, "CARROT_RAID_004", "Carrot raid is not the current game for this room.");

    private final HttpStatus status;
    private final String code;
    private final String message;
}
