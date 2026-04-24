package com.ssafy.be.domain.wordmemory.dto.inbound;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 진행도 메시지 (클라 → 서버).
 *
 * STOMP 목적지: /app/game/word-memory/{sessionId}/progress
 *
 * [특징]
 *   - 200ms throttle되어 들어옴 (FE useWordMemoryGame.ts 참조)
 *   - 검증 X, 랭킹 연출용 데이터
 *   - score만 보내고 단어 목록은 보내지 않음 (트래픽 절약)
 *
 * [서버 처리]
 *   1. Redis ZSET 업데이트 (ZADD session:{id}:scores score userId)
 *   2. 별도 브로드캐스트 X (500ms 틱 스케줄러가 주기적 발행)
 */
public record ProgressMessage(
        @NotNull
        @Min(0)
        @Max(100)  // wordCount 최대치와 연동 가능. 일단 하드 상한.
        Integer score
) {}