package com.ssafy.be.domain.drawing.model;

import lombok.Builder;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Draw-AI 한 라운드 메타.
 *
 * - target: 이번 라운드 키워드 (영문 클래스명, FE가 KO/EMOJI 매핑)
 * - allTargets: 게임 전체 5라운드의 키워드 목록 (중복 검출/디버깅용, 라운드별 broadcast엔 target만 사용)
 * - startedAt: 라운드 playable 시작 시각 (handleResync에서 epoch 역산용)
 */
@Builder
public record DrawingRound(
        int roundNumber,
        int totalRounds,
        String target,
        List<String> allTargets,
        int timeLimitSec,
        LocalDateTime startedAt
) {
    public static DrawingRound of(
            int roundNumber,
            int totalRounds,
            String target,
            List<String> allTargets,
            int timeLimitSec,
            LocalDateTime startedAt
    ) {
        return DrawingRound.builder()
                .roundNumber(roundNumber)
                .totalRounds(totalRounds)
                .target(target)
                .allTargets(allTargets)
                .timeLimitSec(timeLimitSec)
                .startedAt(startedAt)
                .build();
    }
}
