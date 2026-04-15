package com.ssafy.be.domain.user.model;

import lombok.Builder;

@Builder
public record Guest(
        Long userId,
        String nickname
) {
    public static Guest of(Long userId, String nickname) {
        return Guest.builder()
                .userId(userId)
                .nickname(nickname)
                .build();
    }
}
