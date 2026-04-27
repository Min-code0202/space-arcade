package com.ssafy.be.domain.dashdash.dto.response;

public record DashParticipantResponse(
        String nickname,
        int rank,
        int score
) {
    public static DashParticipantResponse of(String nickname, int rank, int score) {
        return new DashParticipantResponse(nickname, rank, score);
    }
}
