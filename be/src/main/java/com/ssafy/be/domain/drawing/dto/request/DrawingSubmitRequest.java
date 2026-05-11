package com.ssafy.be.domain.drawing.dto.request;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Builder;

@Builder
@JsonIgnoreProperties(ignoreUnknown = true)
public record DrawingSubmitRequest(
        /** FE TF.js 추론 정확도(0~100 정수). caller가 [0,100]로 캡함. */
        int score,
        /**
         * 클라가 플레이한 라운드 번호. 생략 시 서버 Redis의 현재 라운드와 동일하게 처리.
         * 다음 라운드 START 이후 지연 도착하면 Redis 현재 라운드만 보고 저장하면 오분류되므로
         * MZ_TYPING과 동일하게 명시 권장.
         */
        @JsonProperty("roundNumber")
        @JsonAlias({"round_number"})
        Integer roundNumber
) {
}
