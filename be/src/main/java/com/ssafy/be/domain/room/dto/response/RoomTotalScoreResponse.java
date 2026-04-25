package com.ssafy.be.domain.room.dto.response;

import com.ssafy.be.domain.room.model.TotalScore;
import lombok.Builder;

@Builder
public record RoomTotalScoreResponse(
        String nickname,
        int rank,
        double score
) {
    public static RoomTotalScoreResponse of(String nickname, int rank, double score) {
        return RoomTotalScoreResponse.builder()
                .nickname(nickname)
                .rank(rank)
                .score(score)
                .build();
    }
}
