package com.ssafy.be.domain.mirrortyping.dto.response;

import lombok.Builder;

import java.time.LocalDateTime;
import java.util.List;

@Builder
public record MirrorScoreUpdateResponse(
        List<MirrorParticipantResponse> participants,
        LocalDateTime updatedAt
) {
    public static MirrorScoreUpdateResponse of(List<MirrorParticipantResponse> participants, LocalDateTime updatedAt) {
        return MirrorScoreUpdateResponse.builder()
                .participants(participants)
                .updatedAt(updatedAt)
                .build();
    }
}
