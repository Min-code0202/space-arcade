package com.ssafy.be.domain.drilldown.dto.request;

import com.ssafy.be.domain.drilldown.constant.DrillDownConstants;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 진행 깊이 보고 (클라 → 서버).
 *
 * STOMP 라우팅: eventType=DRILL_DOWN_PROGRESS, payload={ currentDepth }
 *
 * [용도]
 *   FE가 1초 throttle로 현재 깊이를 보고. 서버는 세션에 누적해 두지만
 *   기본 흐름에서는 broadcast하지 않음(라이브 사이드바 갱신은 추후 확장 여지).
 *
 * [검증]
 *   @Valid로 음수, MAX_REASONABLE_DEPTH 초과 차단.
 */
public record DrillDownProgressRequest(
        @NotNull
        @Min(value = 0, message = "현재 깊이는 0 이상이어야 합니다")
        @Max(value = DrillDownConstants.MAX_REASONABLE_DEPTH,
             message = "현재 깊이가 비정상적으로 큽니다")
        Integer currentDepth
) {
}
