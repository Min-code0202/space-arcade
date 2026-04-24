package com.ssafy.be.domain.blossomslash.model;

import java.time.Instant;

public record BlossomSlashPlayer(
        Long userId,
        String nickname,
        int score,
        int floor,
        long lastSuccessAt,
        boolean finished,
        boolean disconnected,
        Instant updatedAt,
        Instant finishedAt
) {
    public static BlossomSlashPlayer create(Long userId, String nickname, Instant now) {
        return new BlossomSlashPlayer(
                userId,
                nickname,
                0,
                0,
                0L,
                false,
                false,
                now,
                null
        );
    }

    public BlossomSlashPlayer updateScore(int nextScore, int nextFloor, long nextLastSuccessAt, Instant now) {
        return new BlossomSlashPlayer(
                userId,
                nickname,
                nextScore,
                nextFloor,
                nextLastSuccessAt,
                finished,
                disconnected,
                now,
                finishedAt
        );
    }

    public BlossomSlashPlayer finish(int finalScore, Instant now) {
        int resolvedScore = Math.max(score, finalScore);

        return new BlossomSlashPlayer(
                userId,
                nickname,
                resolvedScore,
                floor,
                lastSuccessAt,
                true,
                false,
                now,
                now
        );
    }

    public BlossomSlashPlayer disconnect(Instant now) {
        return new BlossomSlashPlayer(
                userId,
                nickname,
                score,
                floor,
                lastSuccessAt,
                finished,
                true,
                now,
                finishedAt
        );
    }
}
