package com.ssafy.be.domain.inthehexagon.model;

import lombok.Builder;

import java.time.Instant;

@Builder
public record HexagonPlayer(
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
    public static HexagonPlayer create(Long userId, String nickname, Instant now) {
        return HexagonPlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .score(0)
                .combo(0)
                .finished(false)
                .disconnected(false)
                .lastUpdatedAt(now)
                .build();
    }

    public HexagonPlayer updateScore(int score, int combo, Instant now, Instant clientSentAt) {
        return HexagonPlayer.builder()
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

    public HexagonPlayer finish(int finalScore, Instant now) {
        return HexagonPlayer.builder()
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

    public HexagonPlayer markDisconnected(Instant now) {
        return HexagonPlayer.builder()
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
