package com.ssafy.be.domain.wordmemory.dto.outbound;

import java.util.List;

/**
 * 게임 시작 페이로드 (서버 → 개인).
 *
 * STOMP 목적지: /user/queue/game/word-memory/start
 *   - 개인 채널(/user/queue)로 전송: 플레이어마다 셔플 순서가 다르므로
 *
 * [FE 계약]
 *   이 페이로드는 FE의 WordMemoryGame 컴포넌트 props와 매핑됨:
 *   - serverStartAt → config.serverStartAt
 *   - words        → config.payload.words
 */
public record StartPayload(
        long serverStartAt,          // 서버 기준 게임 시작 시각 (ms)
        int memorizeDurationSec,     // FE가 타이머 계산에 사용
        int inputDurationSec,
        List<String> words           // 이 플레이어에게 보여줄 단어 (셔플됨)
) {}