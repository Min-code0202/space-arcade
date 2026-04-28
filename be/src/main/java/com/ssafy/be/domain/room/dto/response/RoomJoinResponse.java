package com.ssafy.be.domain.room.dto.response;

import lombok.Builder;

@Builder
public record RoomJoinResponse(
        String nickname,
        int participantCount
) {
    public static RoomJoinResponse of(String nickname, int participantCount) {
        return RoomJoinResponse.builder()
                .nickname(nickname)
                .participantCount(participantCount)
                .build();
    }
}
