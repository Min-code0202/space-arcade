package com.ssafy.be.global.metrics;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Prometheus를 5분 주기로 폴링해 지정된 메트릭들의 인스턴스별 값을 metric_snapshot 테이블에 저장한다.
 *
 * LB 환경에서 중복 INSERT를 막기 위해 METRICS_SNAPSHOT_ENABLED=true인 단일 인스턴스에서만 동작한다.
 * 메트릭 자체는 모든 인스턴스가 /actuator/prometheus로 노출하고, 이 스케줄러는 Prometheus가 보유한
 * 모든 인스턴스 라벨을 응답에서 받아 한 번에 기록한다.
 */
@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "metrics.snapshot.enabled", havingValue = "true")
public class MetricSnapshotScheduler {
    private static final long INTERVAL_MS = 5 * 60 * 1000L;

    private final PrometheusClient prometheusClient;
    private final MetricSnapshotRepository repository;

    @Value("${metrics.snapshot.queries}")
    private List<String> queries;

    @Scheduled(fixedRate = INTERVAL_MS)
    public void snapshot() {
        LocalDateTime recordedAt = LocalDateTime.now();
        List<MetricSnapshot> rows = new ArrayList<>();

        for (String query : queries) {
            try {
                List<PrometheusClient.Sample> samples = prometheusClient.query(query);
                for (PrometheusClient.Sample sample : samples) {
                    rows.add(MetricSnapshot.builder()
                            .name(query)
                            .instance(sample.instance())
                            .value(sample.value())
                            .recordedAt(recordedAt)
                            .build());
                }
            } catch (Exception e) {
                log.warn("Metric snapshot query failed query={}", query, e);
            }
        }

        if (rows.isEmpty()) {
            log.info("Metric snapshot produced no rows at {}", recordedAt);
            return;
        }

        repository.saveAll(rows);
        log.info("Metric snapshot saved {} rows at {}", rows.size(), recordedAt);
    }
}
