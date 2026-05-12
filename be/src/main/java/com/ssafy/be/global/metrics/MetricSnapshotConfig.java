package com.ssafy.be.global.metrics;

import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.web.client.RestTemplate;

import java.time.Duration;

/**
 * MetricSnapshotScheduler용 @EnableScheduling 활성화 및 Prometheus 호출용 RestTemplate 빈 제공.
 *
 * 다른 도메인의 @Scheduled에 영향이 없도록 도메인별 SchedulingConfig 패턴
 * (WordMemorySchedulingConfig 등)을 따른다.
 */
@Configuration
@EnableScheduling
public class MetricSnapshotConfig {

    @Bean(name = "metricsRestTemplate")
    public RestTemplate metricsRestTemplate(RestTemplateBuilder builder) {
        return builder
                .connectTimeout(Duration.ofSeconds(3))
                .readTimeout(Duration.ofSeconds(5))
                .build();
    }
}
