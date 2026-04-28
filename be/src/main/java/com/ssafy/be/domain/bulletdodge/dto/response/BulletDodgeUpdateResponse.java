package com.ssafy.be.domain.bulletdodge.dto.response;

/**
 * BULLET_DODGE_UPDATE broadcast payload.
 *   /topic/room/{roomId}
 *
 * 누군가 사망/클리어 처리 직후 broadcast. FE는 토스트("X 탈락!" / "Y 클리어!") + HUD 갱신.
 */
public record BulletDodgeUpdateResponse(
        int finishedCount,
        int totalCount,
        Long userId,
        String nickname,
        double survivalTimeSec,
        boolean cleared
) {
}
