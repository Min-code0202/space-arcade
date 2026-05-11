package com.ssafy.be.domain.elementclash.model;

import lombok.Builder;

import java.time.Instant;

@Builder
public record ElementClashPlayer(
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
    public static ElementClashPlayer create(Long userId, String nickname, Instant now) {
        return ElementClashPlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .score(0)
                .combo(0)
                .finished(false)
                .disconnected(false)
                .lastUpdatedAt(now)
                .build();
    }

    public ElementClashPlayer updateLiveScore(int score, int combo, Instant now, Instant clientSentAt) {
        return ElementClashPlayer.builder()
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

    public ElementClashPlayer finish(int finalScore, Instant now, Instant clientSentAt) {
        // 라이브 score보다 final이 작은 비정상 케이스 방어 — 최댓값 유지.
        int resolvedScore = Math.max(score, finalScore);

        return ElementClashPlayer.builder()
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

    public ElementClashPlayer markDisconnected(Instant now) {
        return ElementClashPlayer.builder()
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
