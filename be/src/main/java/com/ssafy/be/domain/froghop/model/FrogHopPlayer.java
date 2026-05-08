package com.ssafy.be.domain.froghop.model;

import lombok.Builder;

import java.time.Instant;

@Builder
public record FrogHopPlayer(
        Long userId,
        String nickname,
        int score,
        int bestScore,
        int row,
        boolean ready,
        boolean finished,
        boolean disconnected,
        Instant lastUpdatedAt,
        Instant finishedAt
) {
    public static FrogHopPlayer create(Long userId, String nickname, Instant now) {
        return FrogHopPlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .score(0)
                .bestScore(0)
                .row(0)
                .ready(false)
                .finished(false)
                .disconnected(false)
                .lastUpdatedAt(now)
                .build();
    }

    public FrogHopPlayer markReady(Instant now) {
        return FrogHopPlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .score(score)
                .bestScore(bestScore)
                .row(row)
                .ready(true)
                .finished(finished)
                .disconnected(false)
                .lastUpdatedAt(now)
                .finishedAt(finishedAt)
                .build();
    }

    public FrogHopPlayer updateLiveScore(int score, int bestScore, int row, Instant now) {
        // 단조 증가만 허용 (사망 시 score=0/row=0 일시적 리셋이 들어와도 bestScore는 보존)
        int monotonicBest = Math.max(this.bestScore, bestScore);
        return FrogHopPlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .score(Math.max(0, score))
                .bestScore(monotonicBest)
                .row(Math.max(0, row))
                .ready(ready)
                .finished(finished)
                .disconnected(false)
                .lastUpdatedAt(now)
                .finishedAt(finishedAt)
                .build();
    }

    public FrogHopPlayer finish(int reportedScore, Instant now) {
        int resolved = Math.max(bestScore, Math.max(0, reportedScore));
        return FrogHopPlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .score(resolved)
                .bestScore(resolved)
                .row(row)
                .ready(ready)
                .finished(true)
                .disconnected(false)
                .lastUpdatedAt(now)
                .finishedAt(now)
                .build();
    }

    public FrogHopPlayer markDisconnected(Instant now) {
        return FrogHopPlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .score(score)
                .bestScore(bestScore)
                .row(row)
                .ready(ready)
                .finished(finished)
                .disconnected(true)
                .lastUpdatedAt(now)
                .finishedAt(finishedAt)
                .build();
    }
}
