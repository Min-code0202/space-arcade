package com.ssafy.be.domain.inthehexagon.dto.response;

public record HexagonParticipantResponse(
        String nickname,
        int rank,
        int score
) {
    public static HexagonParticipantResponse of(String nickname, int rank, int score) {
        return new HexagonParticipantResponse(nickname, rank, score);
    }
}
