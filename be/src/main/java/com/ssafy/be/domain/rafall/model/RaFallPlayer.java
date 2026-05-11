package com.ssafy.be.domain.rafall.model;

import java.time.Instant;

public record RaFallPlayer(
        Long userId,
        String nickname,
        int score,
        boolean finished,
        boolean disconnected,
        Instant updatedAt,
        Instant finishedAt
) {
    public static RaFallPlayer create(Long userId, String nickname, Instant now) {
        return new RaFallPlayer(userId, nickname, 0, false, false, now, null);
    }

    public RaFallPlayer updateScore(int nextScore, Instant now) {
        return new RaFallPlayer(
                userId, nickname, nextScore, finished, disconnected, now, finishedAt
        );
    }

    public RaFallPlayer finish(int finalScore, Instant now) {
        int resolvedScore = Math.max(score, finalScore);
        return new RaFallPlayer(
                userId, nickname, resolvedScore, true, false, now, now
        );
    }

    public RaFallPlayer disconnect(Instant now) {
        return new RaFallPlayer(
                userId, nickname, score, finished, true, now, finishedAt
        );
    }
}
