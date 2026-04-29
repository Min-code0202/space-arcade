package com.ssafy.be.domain.room.dto.response;

import lombok.Builder;

@Builder
public record RoomLeaveResponse(
        String leftNickname,
        int participantCount
) {
    public static RoomLeaveResponse of(String leftNickname, int participantCount) {
        return RoomLeaveResponse.builder()
                .leftNickname(leftNickname)
                .participantCount(participantCount)
                .build();
    }
}
