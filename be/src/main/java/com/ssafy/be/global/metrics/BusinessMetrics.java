package com.ssafy.be.global.metrics;

import com.ssafy.be.domain.room.model.type.RoomStatus;
import com.ssafy.be.domain.room.repository.RoomListRepository;
import com.ssafy.be.domain.room.repository.RoomParticipantRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.concurrent.atomic.AtomicLong;

/**
 * 비즈니스 메트릭 — Grafana/Prometheus 노출 + MetricSnapshotScheduler가 5분 주기로 DB 적재.
 *
 * [지표]
 *   site_active_users — 닉네임 입력(JWT 발급) 후 사이트 어떤 기능이든 최근 5분 내 HTTP 요청을
 *                        보낸 고유 사용자 수. cluster-wide (Redis ZSET, userId dedup).
 *   game_active_players — 현재 PLAYING 상태 룸의 총 참가자 수. cluster-wide.
 *
 * [갱신 주기]
 *   AtomicLong을 5초 주기 @Scheduled로 갱신, Micrometer Gauge가 그 값을 lambda로 노출.
 *   Gauge가 lambda 내부에서 매번 Redis 조회를 하면 Prometheus scrape 빈도(15s)에 맞춰
 *   요청 폭주 가능 → 캐시된 값 노출 + 별도 스케줄러로 갱신이 정석.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class BusinessMetrics {

    private final MeterRegistry meterRegistry;
    private final ActiveUserRepository activeUserRepository;
    private final RoomListRepository roomListRepository;
    private final RoomRepository roomRepository;
    private final RoomParticipantRepository roomParticipantRepository;

    /** 캐시된 site_active_users 값. 5초 주기로 갱신. */
    private final AtomicLong siteActiveUsersGauge = new AtomicLong(0);
    /** 캐시된 game_active_players 값. 5초 주기로 갱신. */
    private final AtomicLong gameActivePlayersGauge = new AtomicLong(0);

    @PostConstruct
    void registerGauges() {
        Gauge.builder("site.active.users", siteActiveUsersGauge, AtomicLong::get)
                .description("닉네임 입력 후 최근 5분 내 HTTP 요청 보낸 고유 사용자 수 (cluster-wide, userId dedup)")
                .register(meterRegistry);

        Gauge.builder("game.active.players", gameActivePlayersGauge, AtomicLong::get)
                .description("현재 PLAYING 상태 룸의 총 참가자 수 (cluster-wide, userId dedup)")
                .register(meterRegistry);
    }

    /** 5초 주기 갱신 — Prometheus scrape(15s) 대비 충분히 짧고, Redis 부하는 매우 낮음. */
    @Scheduled(fixedRate = 5_000L)
    public void refresh() {
        try {
            siteActiveUsersGauge.set(activeUserRepository.activeCount());
        } catch (Exception e) {
            log.warn("site_active_users gauge refresh failed: {}", e.getMessage());
        }

        try {
            long players = 0;
            for (String roomId : roomListRepository.findAll()) {
                var roomOpt = roomRepository.findById(roomId);
                if (roomOpt.isEmpty()) continue;
                if (roomOpt.get().status() != RoomStatus.PLAYING) continue;
                players += roomParticipantRepository.findAll(roomId).size();
            }
            gameActivePlayersGauge.set(players);
        } catch (Exception e) {
            log.warn("game_active_players gauge refresh failed: {}", e.getMessage());
        }
    }
}
