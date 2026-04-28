package com.ssafy.be.domain.mirrortyping.dto.response;

import lombok.Builder;

@Builder
public record MirrorParticipantResponse(
        Long userId,
        String nickname,
        long score,
        int rank
) {
    public static MirrorParticipantResponse of(Long userId, String nickname, long score, int rank) {
        return MirrorParticipantResponse.builder()
                .userId(userId)
                .nickname(nickname)
                .score(score)
                .rank(rank)
                .build();
    }
}
