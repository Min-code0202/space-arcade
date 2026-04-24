package com.ssafy.be.domain.bulletdodge.dto.request;

/**
 * 클리어 보고 (클라 → 서버).
 *
 * STOMP 목적지: /app/bulletdodge/{sessionId}/clear
 *
 * [페이로드가 비어있는 이유]
 *   클리어는 "60초를 버텼다"는 단일 사실. 시간은 서버가 알고 있고
 *   동점 처리를 위해 모든 클리어자의 survivalTime을 60.0으로 고정함.
 *   클라가 시간을 보내봐야 무시되므로 처음부터 받지 않음.
 *
 * [STOMP 빈 record 처리]
 *   Jackson은 빈 본문을 빈 record로 역직렬화 가능. content-type만 application/json이면 OK.
 */
public record PlayerClearRequest() {}
