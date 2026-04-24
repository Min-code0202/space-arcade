package com.ssafy.be.domain.bulletdodge.dto.request;

import com.ssafy.be.domain.bulletdodge.constant.BulletDodgeConstants;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

/**
 * 사망 보고 (클라 → 서버).
 *
 * STOMP 목적지: /app/bulletdodge/{sessionId}/death
 *
 * [신뢰 정책 - 하이브리드]
 *   클라가 충돌 판정해서 생존시간을 보고. 서버는 검증만.
 *   - @Valid로 명백히 비정상 값(음수, 60초 초과)은 차단
 *   - 서버는 startedAt 기준 경과시간 + 허용 오차로 추가 검증 (Service 레이어)
 */
public record PlayerDeathRequest(
        @NotNull
        @DecimalMin(value = "0.0", message = "생존시간은 0초 이상이어야 합니다")
        @DecimalMax(value = "60.0", message = "생존시간은 게임 시간(60초) 이하여야 합니다")
        Double survivalTimeSec
) {
    public static double maxAllowed() {
        return BulletDodgeConstants.GAME_DURATION_SEC;
    }
}
