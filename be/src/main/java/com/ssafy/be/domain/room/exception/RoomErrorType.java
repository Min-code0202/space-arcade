package com.ssafy.be.domain.room.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

import static org.springframework.http.HttpStatus.*;


@Getter
@AllArgsConstructor
public enum RoomErrorType implements BaseErrorType {
    INVALID_GAME_COUNT(BAD_REQUEST, "ROOM_001", "게임 개수가 유효 범위를 벗어났습니다."),
    ROOM_NOT_FOUND(NOT_FOUND, "ROOM_002", "존재하지 않는 방입니다."),
    ROOM_NOT_WAITING(BAD_REQUEST, "ROOM_003", "대기 중인 방이 아닙니다."),
    ROOM_FULL(BAD_REQUEST, "ROOM_004", "방 인원이 모두 찼습니다."),
    ALREADY_JOINED_ROOM(BAD_REQUEST, "ROOM_005", "이미 참가한 방입니다."),
    INVALID_ROOM_EVENT_TYPE(NOT_FOUND, "ROOM_006", "존재하지 않는 방 이벤트 타입입니다."),
    ROOM_EVENT_FORBIDDEN(FORBIDDEN, "ROOM_007", "해당 방 이벤트를 수행할 권한이 없습니다."),
    ROOM_GAME_INDEX_NOT_FOUND(NOT_FOUND, "ROOM_008", "해당 인덱스의 방 게임이 존재하지 않습니다."),
    ROOM_GAME_INDEX_ENDED(BAD_REQUEST, "ROOM_009", "진행할 다음 게임이 존재하지 않습니다."),
    ROOM_TITLE_LENGTH_LONG(BAD_REQUEST, "ROOM_010", "방 길이가 너무 깁니다."),
    ROOM_TITLE_DUPLICATE(BAD_REQUEST, "ROOM_011", "이미 사용 중인 방 이름입니다."),
    ROOM_PIN_REQUIRED(BAD_REQUEST, "ROOM_012", "비공개 방입니다. 코드를 입력해 주세요."),
    ROOM_INVALID_PIN(BAD_REQUEST, "ROOM_013", "코드가 올바르지 않습니다."),
    INVALID_DEMO_GAMES(BAD_REQUEST, "ROOM_014", "방 제목의 [DEMO:...] 게임 목록이 올바르지 않습니다."),
    DEMO_COUNT_MISMATCH(BAD_REQUEST, "ROOM_015", "방 제목의 게임 개수와 차원 수가 일치하지 않습니다."),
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
