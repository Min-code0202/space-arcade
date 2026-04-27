package com.ssafy.be.domain.dashdash.model;

import lombok.Builder;

import java.time.Instant;

@Builder
public record DashPlayer(
        Long userId,
        String nickname,
        int score,
        int combo,
        boolean finished,
        boolean disconnected,
        Instant lastUpdatedAt,
        Instant lastClientSentAt,
        Instant finishedAt
) {
    public static DashPlayer create(Long userId, String nickname, Instant now) {
        return DashPlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .score(0)
                .combo(0)
                .finished(false)
                .disconnected(false)
                .lastUpdatedAt(now)
                .build();
    }

    public DashPlayer updateScore(int score, int combo, Instant now, Instant clientSentAt) {
        return DashPlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .score(score)
                .combo(combo)
                .finished(finished)
                .disconnected(false)
                .lastUpdatedAt(now)
                .lastClientSentAt(clientSentAt)
                .finishedAt(finishedAt)
                .build();
    }

    public DashPlayer finish(int finalScore, Instant now) {
        return DashPlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .score(Math.max(score, finalScore))
                .combo(combo)
                .finished(true)
                .disconnected(false)
                .lastUpdatedAt(now)
                .lastClientSentAt(lastClientSentAt)
                .finishedAt(now)
                .build();
    }

    public DashPlayer markDisconnected(Instant now) {
        return DashPlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .score(score)
                .combo(combo)
                .finished(finished)
                .disconnected(true)
                .lastUpdatedAt(now)
                .lastClientSentAt(lastClientSentAt)
                .finishedAt(finishedAt)
                .build();
    }
}
