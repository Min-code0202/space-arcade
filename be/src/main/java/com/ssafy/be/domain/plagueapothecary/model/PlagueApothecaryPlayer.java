package com.ssafy.be.domain.plagueapothecary.model;

import java.time.Instant;

public record PlagueApothecaryPlayer(
        Long userId,
        String nickname,
        int score,
        boolean finished,
        boolean disconnected,
        Instant updatedAt,
        Instant finishedAt
) {
    public static PlagueApothecaryPlayer create(Long userId, String nickname, Instant now) {
        return new PlagueApothecaryPlayer(userId, nickname, 0, false, false, now, null);
    }

    public PlagueApothecaryPlayer updateScore(int nextScore, Instant now) {
        return new PlagueApothecaryPlayer(
                userId, nickname, nextScore, finished, disconnected, now, finishedAt
        );
    }

    public PlagueApothecaryPlayer finish(int finalScore, Instant now) {
        int resolvedScore = Math.max(score, finalScore);
        return new PlagueApothecaryPlayer(
                userId, nickname, resolvedScore, true, false, now, now
        );
    }

    public PlagueApothecaryPlayer disconnect(Instant now) {
        return new PlagueApothecaryPlayer(
                userId, nickname, score, finished, true, now, finishedAt
        );
    }
}
