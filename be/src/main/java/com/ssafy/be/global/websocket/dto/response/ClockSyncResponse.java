package com.ssafy.be.global.websocket.dto.response;

/**
 * NTP 스타일 시계 동기화용 PONG 응답. BE → FE PRIVATE.
 *
 * - clientTime: FE가 보낸 t0를 그대로 echo (FE가 매칭 + RTT 계산용).
 * - serverTime: BE가 응답을 만든 시각 t1 (epoch ms).
 *
 * FE는 응답 받은 t3로 다음 계산:
 *   rtt        = t3 - t0
 *   oneWay     = rtt / 2
 *   trueOffset = serverTime - clientTime - oneWay
 *
 * 단순 (serverTime - clientTime)은 편도 latency만큼 편향됨 → trueOffset은 그 편향 제거.
 */
public record ClockSyncResponse(long clientTime, long serverTime) {}
