package com.ssafy.be.domain.drilldown.service;

import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * DRILL_DOWN 게임의 WebSocket sessionId ↔ (roomId, userId) 바인딩 레지스트리.
 * disconnect 시 해당 사용자를 markFinished(0m)로 등록하여 isAllFinished 트리거 → GAME_END 누락 방어.
 *
 * BulletDodgeSessionRegistry 구조를 그대로 따라감 (멀티탭 active 세션 카운트 포함).
 */
@Component
public class DrillDownSessionRegistry {
    private final ConcurrentHashMap<String, SessionBinding> bindingsBySessionId = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Set<String>> sessionsByRoomUser = new ConcurrentHashMap<>();

    public void bind(String sessionId, String roomId, Long userId) {
        if (sessionId == null || sessionId.isBlank()) {
            return;
        }

        bindingsBySessionId.put(sessionId, new SessionBinding(roomId, userId));
        sessionsByRoomUser.computeIfAbsent(roomUserKey(roomId, userId), ignored -> ConcurrentHashMap.newKeySet())
                .add(sessionId);
    }

    public SessionBinding remove(String sessionId) {
        if (sessionId == null || sessionId.isBlank()) {
            return null;
        }

        SessionBinding binding = bindingsBySessionId.remove(sessionId);
        if (binding == null) {
            return null;
        }

        String roomUserKey = roomUserKey(binding.roomId(), binding.userId());
        Set<String> sessions = sessionsByRoomUser.get(roomUserKey);
        if (sessions != null) {
            sessions.remove(sessionId);
            if (sessions.isEmpty()) {
                sessionsByRoomUser.remove(roomUserKey);
            }
        }

        return binding;
    }

    public boolean hasActiveSession(String roomId, Long userId) {
        Set<String> sessions = sessionsByRoomUser.get(roomUserKey(roomId, userId));
        return sessions != null && !sessions.isEmpty();
    }

    private String roomUserKey(String roomId, Long userId) {
        return roomId + ":" + userId;
    }

    public record SessionBinding(
            String roomId,
            Long userId
    ) {
    }
}
