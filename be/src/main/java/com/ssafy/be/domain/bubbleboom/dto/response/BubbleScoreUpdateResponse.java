package com.ssafy.be.domain.bubbleboom.dto.response;

import lombok.Builder;

import java.time.LocalDateTime;
import java.util.List;

@Builder
public record BubbleScoreUpdateResponse(
        List<BubbleParticipantResponse> participants,
        LocalDateTime updatedAt
) {
    public static BubbleScoreUpdateResponse of(List<BubbleParticipantResponse> participants, LocalDateTime updatedAt) {
        return BubbleScoreUpdateResponse.builder()
                .participants(participants)
                .updatedAt(updatedAt)
                .build();
    }
}
