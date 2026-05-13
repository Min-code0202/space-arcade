package com.ssafy.be.domain.dev.dto.request;

import jakarta.validation.constraints.NotEmpty;

import java.util.List;

/**
 * dev: 방의 게임 목록 교체.
 *
 * 예: { "gameTypes": ["DRILL_DOWN"] }
 *     { "gameTypes": ["DRILL_DOWN", "FROG_HOP", "BUBBLE_BOOM"] }
 */
public record SetRoomGamesRequest(
        @NotEmpty(message = "gameTypes는 비어있을 수 없습니다")
        List<String> gameTypes
) {
}
