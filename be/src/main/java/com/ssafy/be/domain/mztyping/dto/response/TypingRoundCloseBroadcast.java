package com.ssafy.be.domain.mztyping.dto.response;

import lombok.Builder;

/**
 * 플레이 입력 종료 시각 도달 알림 — 클라이언트는 수신 즉시 TYPING_SUBMIT을 보내고,
 * 서버는 이후 {@code ROUND_END_SUBMIT_GRACE_MS} 뒤에 TYPING_END(리더보드)를 브로드캐스트한다.
 */
@Builder
public record TypingRoundCloseBroadcast(
        int roundNumber,
        long playEndsAtEpochMs
) {
    public static TypingRoundCloseBroadcast of(int roundNumber, long playEndsAtEpochMs) {
        return TypingRoundCloseBroadcast.builder()
                .roundNumber(roundNumber)
                .playEndsAtEpochMs(playEndsAtEpochMs)
                .build();
    }
}
