package com.ssafy.be.domain.wordmemory.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * 단어 외우기 게임의 @Scheduled 동작을 활성화한다.
 *
 * [왜 별도 Config?]
 *   - BeApplication에 @EnableScheduling을 달면 다른 도메인에 예상치 못한 영향
 *   - 이 모듈의 LeaderboardBroadcaster만 @Scheduled 사용하므로 여기서 활성화
 *   - 여러 도메인이 스케줄링을 공유하게 되면 공통 Config로 승격하면 됨
 */
@Configuration
@EnableScheduling
public class WordMemorySchedulingConfig {
}
