package com.ssafy.be.domain.bulletdodge.dto.response;

/**
 * BULLET_DODGE_START broadcast payload.
 *   /topic/room/{roomId}
 *
 * 모든 참가자가 같은 seed로 동일한 탄막 패턴 시뮬레이션.
 * FE는 serverStartAt 기준으로 카운트다운/타이머 동기화.
 */
public record BulletDodgeStartResponse(
        String matchId,
        long serverNow,
        long scheduledStartAt,
        long seed,
        int gameDurationSec,
        int phaseDurationSec
) {
}
