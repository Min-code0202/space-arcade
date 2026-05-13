package com.ssafy.be.domain.drilldown.dto.request;

import com.ssafy.be.domain.drilldown.constant.DrillDownConstants;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 라운드 종료 보고 (클라 → 서버).
 *
 * STOMP 라우팅: eventType=DRILL_DOWN_FINISH, payload={ finalDepth }
 *
 * [점수 정책]
 *   광물 보너스 점수 기능 제거 — score = finalDepth.
 *   서버에서 finalDepth 그대로 신뢰하되 0 ≤ finalDepth ≤ MAX_REASONABLE_DEPTH 검증.
 */
public record DrillDownFinishRequest(
        @NotNull
        @Min(value = 0, message = "최종 깊이는 0 이상이어야 합니다")
        @Max(value = DrillDownConstants.MAX_REASONABLE_DEPTH,
             message = "최종 깊이가 비정상적으로 큽니다")
        Integer finalDepth
) {
}
