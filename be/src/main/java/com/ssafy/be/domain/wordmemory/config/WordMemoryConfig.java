package com.ssafy.be.domain.wordmemory.config;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 단어 외우기 게임 설정.
 *
 * game_definitions 테이블의 config_json 컬럼에 저장된 JSON이 이 객체로 매핑된다.
 *
 * [config 예시]
 * {
 *   "memorizeDurationSec": 30,
 *   "inputDurationSec": 60,
 *   "wordCount": 30
 * }
 *
 * [왜 record인가]
 *   - 불변성: 게임 시작 후 설정 바뀌면 절대 안 됨
 *   - equals/hashCode 자동 생성
 *   - Jackson 역직렬화 기본 지원 (Spring Boot 3+)
 *
 * [왜 검증 어노테이션]
 *   - 운영자가 Swagger로 이상한 값 넣는 사고 방지
 *   - wordCount 10 미만이면 게임 성립 X, 60 초과면 화면 깨짐
 */
public record WordMemoryConfig(
        @NotNull
        @Min(value = 10, message = "암기 시간은 최소 10초 이상이어야 합니다")
        @Max(value = 120, message = "암기 시간은 최대 120초까지 가능합니다")
        Integer memorizeDurationSec,

        @NotNull
        @Min(value = 30, message = "입력 시간은 최소 30초 이상이어야 합니다")
        @Max(value = 300, message = "입력 시간은 최대 300초까지 가능합니다")
        Integer inputDurationSec,

        @NotNull
        @Min(value = 10, message = "단어 개수는 최소 10개 이상이어야 합니다")
        @Max(value = 60, message = "단어 개수는 최대 60개까지 가능합니다")
        Integer wordCount
) {
    /** 게임 전체 시간 (ms) - 타임아웃 계산용 */
    public long totalDurationMs() {
        return (memorizeDurationSec + inputDurationSec) * 1000L;
    }

    public long memorizeDurationMs() {
        return memorizeDurationSec * 1000L;
    }

    public long inputDurationMs() {
        return inputDurationSec * 1000L;
    }
}