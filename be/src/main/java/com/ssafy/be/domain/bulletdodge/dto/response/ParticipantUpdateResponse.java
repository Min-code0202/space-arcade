package com.ssafy.be.domain.bulletdodge.dto.response;

/**
 * 참가자 상태 업데이트 (서버 → 방).
 *
 * STOMP 목적지: /topic/bulletdodge/{sessionId}/update
 *
 * [발행 시점]
 *   - 누군가 사망 보고를 마치면
 *   - 누군가 클리어 보고를 마치면
 *
 * [클라 활용]
 *   - aliveCount/totalCount: HUD에 "남은 인원" 표시
 *   - finishedEvent: 사망/클리어 토스트 ("플레이어 X 탈락!")
 *
 * [왜 deadEvent와 clearEvent를 하나로 묶었나]
 *   FE 입장에선 둘 다 "플레이어 X가 게임에서 빠졌다"는 단일 이벤트로 표시 가능.
 *   cleared 플래그로 사망/클리어 구분만 전달.
 */
public record ParticipantUpdateResponse(
        int aliveCount,
        int totalCount,
        FinishedEvent event   // null이면 단순 카운트 동기화 (현재는 항상 채워서 보냄)
) {
    public record FinishedEvent(
            Long userId,
            String nickname,
            double survivalTimeSec,
            boolean cleared       // true=클리어, false=사망
    ) {}
}
