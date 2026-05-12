package com.ssafy.be.domain.drilldown.model;

import lombok.Builder;

import java.time.Instant;

/**
 * 드릴 다운 한 라운드의 매치 정보. Redis에 JSON으로 저장.
 *
 * [멀티 인스턴스 대응]
 *   세션 상태를 JVM 메모리에 두면 ip_hash로 인스턴스가 갈리는 환경에서
 *   FINISH 메시지가 세션 없는 인스턴스로 가 drop 됨. Redis 저장으로 모든 인스턴스 공유.
 *
 * [멱등 종료]
 *   finalized 플래그로 1회 종료 보장. RaFall 패턴과 동일하게 read-check-write로 처리.
 */
@Builder
public record DrillDownMatch(
        String matchId,
        String roomId,
        Instant serverNow,
        Instant scheduledStartAt,
        long seed,
        int expectedParticipantCount,
        boolean finalized,
        Instant finalizedAt
) {
    public static DrillDownMatch create(
            String roomId,
            Instant now,
            Instant scheduledStartAt,
            long seed,
            int expectedParticipantCount
    ) {
        return DrillDownMatch.builder()
                .matchId(roomId)
                .roomId(roomId)
                .serverNow(now)
                .scheduledStartAt(scheduledStartAt)
                .seed(seed)
                .expectedParticipantCount(expectedParticipantCount)
                .finalized(false)
                .build();
    }

    public DrillDownMatch markFinalized(Instant at) {
        return DrillDownMatch.builder()
                .matchId(matchId)
                .roomId(roomId)
                .serverNow(serverNow)
                .scheduledStartAt(scheduledStartAt)
                .seed(seed)
                .expectedParticipantCount(expectedParticipantCount)
                .finalized(true)
                .finalizedAt(at)
                .build();
    }
}
