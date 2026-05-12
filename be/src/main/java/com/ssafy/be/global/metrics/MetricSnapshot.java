package com.ssafy.be.global.metrics;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(
        name = "metric_snapshot",
        indexes = {
                @Index(name = "idx_metric_snapshot_name_recorded_at", columnList = "name, recordedAt"),
                @Index(name = "idx_metric_snapshot_recorded_at", columnList = "recordedAt")
        }
)
public class MetricSnapshot {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false, length = 50)
    private String instance;

    @Column(nullable = false)
    private Double value;

    @Column(nullable = false)
    private LocalDateTime recordedAt;

    @Builder
    private MetricSnapshot(String name, String instance, Double value, LocalDateTime recordedAt) {
        this.name = name;
        this.instance = instance;
        this.value = value;
        this.recordedAt = recordedAt;
    }
}
