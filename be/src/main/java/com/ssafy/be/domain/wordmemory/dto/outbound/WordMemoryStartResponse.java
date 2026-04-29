package com.ssafy.be.domain.wordmemory.dto.outbound;

import java.util.List;

/**
 * WORD_MEMORY_START envelope payload (S → C, PRIVATE).
 *
 * 클라가 WORD_MEMORY_JOIN 송신 후 회신으로 받음.
 * words[]는 플레이어마다 셔플 순서가 다름 (옆자리 컨닝 차단).
 */
public record WordMemoryStartResponse(
        String matchId,
        long serverNow,
        long scheduledStartAt,
        int memorizeDurationSec,
        int inputDurationSec,
        List<String> words
) {
}
