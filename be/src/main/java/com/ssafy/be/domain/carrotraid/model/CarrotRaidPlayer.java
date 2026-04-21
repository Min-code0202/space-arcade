package com.ssafy.be.domain.carrotraid.model;

import lombok.Builder;

import java.time.Instant;

@Builder
public record CarrotRaidPlayer(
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
    public static CarrotRaidPlayer create(Long userId, String nickname, Instant now) {
        return CarrotRaidPlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .score(0)
                .combo(0)
                .finished(false)
                .disconnected(false)
                .lastUpdatedAt(now)
                .build();
    }

    public CarrotRaidPlayer updateLiveScore(int score, int combo, Instant now, Instant clientSentAt) {
        return CarrotRaidPlayer.builder()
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

    public CarrotRaidPlayer finish(int finalScore, Instant now, Instant clientSentAt) {
        int resolvedScore = Math.max(score, finalScore);

        return CarrotRaidPlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .score(resolvedScore)
                .combo(combo)
                .finished(true)
                .disconnected(false)
                .lastUpdatedAt(now)
                .lastClientSentAt(clientSentAt != null ? clientSentAt : lastClientSentAt)
                .finishedAt(now)
                .build();
    }

    public CarrotRaidPlayer markDisconnected(Instant now) {
        return CarrotRaidPlayer.builder()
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
