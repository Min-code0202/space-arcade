package com.ssafy.be.domain.spellcasting.dto.inbound;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * SPELL_CASTING 진행도 메시지 (클라 → 서버).
 *
 * 클라가 누적 점수를 throttle해서 보낸다. 서버는 그대로 ZSET에 덮어씀.
 * (BULLET_DODGE 패턴과 동일 — 클라이언트 점수 신뢰. 부정행위 방지는 후속 과제)
 *
 * [상한값 산정]
 *   - 최대 시퀀스 길이 12, 콤보 캡 5, 라운드 60초.
 *   - 1초당 최대 ~5룬 가정 → 60초 × 5 × (100 base + 200 bonus/12) ≈ 36,000.
 *   - 시퀀스 보너스까지 합쳐 여유 있게 200,000 상한.
 */
public record ProgressMessage(
        @NotNull
        @Min(0)
        @Max(200_000)
        Integer score
) {}
