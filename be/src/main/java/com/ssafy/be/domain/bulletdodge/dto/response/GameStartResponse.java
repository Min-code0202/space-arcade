package com.ssafy.be.domain.bulletdodge.dto.response;

import java.util.List;

/**
 * 게임 시작 신호 (서버 → 방).
 *
 * STOMP 목적지: /topic/bulletdodge/{sessionId}/start
 *
 * [seed]
 *   FE의 SeededRandom에 주입되어 모든 클라가 동일한 탄막 패턴을 시뮬레이션한다.
 *   같은 방의 모든 참가자는 같은 seed를 받음 (공정성).
 *
 * [participants]
 *   참가자 목록. 클라가 화면에 "X명 참가 중" 표시 + 사망 이벤트 처리에 사용.
 */
public record GameStartResponse(
        long seed,
        long serverStartAt,           // 서버 기준 ms 타임스탬프 (FE 카운트다운 동기화)
        int gameDurationSec,
        int phaseDurationSec,
        List<ParticipantInfo> participants
) {
    public record ParticipantInfo(
            Long userId,
            String nickname
    ) {}
}
