package com.ssafy.be.domain.blossomslash.model;

import java.time.Instant;

public record BlossomSlashPlayer(
        String nickname,
        int score,
        int floor,
        long lastSuccessAt,
        boolean finished,
        boolean disconnected,
        Instant joinedAt,
        Instant updatedAt,
        Instant finishedAt,
        Instant disconnectedAt
) {
    public static BlossomSlashPlayer create(String nickname, Instant now) {
        return new BlossomSlashPlayer(
                nickname,
                0,
                0,
                0L,
                false,
                false,
                now,
                now,
                null,
                null
        );
    }

    public BlossomSlashPlayer rejoin(Instant now) {
        return new BlossomSlashPlayer(
                nickname,
                score,
                floor,
                lastSuccessAt,
                finished,
                false,
                joinedAt,
                now,
                finishedAt,
                null
        );
    }

    public BlossomSlashPlayer updateScore(int nextScore, int nextFloor, long nextLastSuccessAt, Instant now) {
        return new BlossomSlashPlayer(
                nickname,
                nextScore,
                nextFloor,
                nextLastSuccessAt,
                finished,
                false,
                joinedAt,
                now,
                finishedAt,
                null
        );
    }

    public BlossomSlashPlayer finish(int finalScore, Instant now) {
        return new BlossomSlashPlayer(
                nickname,
                finalScore,
                floor,
                lastSuccessAt,
                true,
                false,
                joinedAt,
                now,
                now,
                null
        );
    }

    public BlossomSlashPlayer disconnect(Instant now) {
        return new BlossomSlashPlayer(
                nickname,
                score,
                floor,
                lastSuccessAt,
                finished,
                true,
                joinedAt,
                now,
                finishedAt,
                now
        );
    }
}
