package com.ssafy.be.domain.drilldown.dto.request;

import com.ssafy.be.domain.drilldown.constant.DrillDownConstants;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 라운드 종료 보고 (클라 → 서버).
 *
 * STOMP 라우팅: eventType=DRILL_DOWN_FINISH, payload={ finalDepth, mineralBonusDepth, score }
 *
 * [신뢰 정책 - 하이브리드]
 *   클라가 보고한 score를 받아들이되 서버가 추가 검증:
 *   - 음수 / MAX_REASONABLE_DEPTH 초과는 @Valid에서 차단
 *   - service 레이어에서 score == finalDepth + mineralBonusDepth 정합성 검사
 */
public record DrillDownFinishRequest(
        @NotNull
        @Min(value = 0, message = "최종 깊이는 0 이상이어야 합니다")
        @Max(value = DrillDownConstants.MAX_REASONABLE_DEPTH,
             message = "최종 깊이가 비정상적으로 큽니다")
        Integer finalDepth,

        @NotNull
        @Min(value = 0, message = "광물 보너스는 0 이상이어야 합니다")
        @Max(value = DrillDownConstants.MAX_REASONABLE_DEPTH,
             message = "광물 보너스가 비정상적으로 큽니다")
        Integer mineralBonusDepth,

        @NotNull
        @Min(value = 0, message = "점수는 0 이상이어야 합니다")
        @Max(value = DrillDownConstants.MAX_REASONABLE_DEPTH * 2,
             message = "점수가 비정상적으로 큽니다")
        Integer score
) {
}
