package com.ssafy.be.domain.spellcasting.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * SPELL_CASTING 도메인의 @Scheduled 동작 활성화.
 *
 * SpellCastingLeaderboardBroadcaster의 @Scheduled(fixedRate = 500)을 살리기 위해 필요.
 * WordMemory와 동일하게 도메인별 격리.
 */
@Configuration
@EnableScheduling
public class SpellCastingSchedulingConfig {
}
