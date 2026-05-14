package com.ssafy.be.global.websocket.dto.request;

/**
 * NTP 스타일 시계 동기화용 PING 요청. FE → BE.
 * clientTime을 그대로 echo해 FE가 RTT를 측정할 수 있게 한다.
 */
public record ClockSyncRequest(long clientTime) {}
