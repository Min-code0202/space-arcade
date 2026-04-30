package com.ssafy.be.domain.bubbleboom.service;

import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * BUBBLE_BOOM 게임의 WebSocket sessionId ↔ (roomId, userId) 바인딩 레지스트리.
 * disconnect 시 어느 user의 세션이 끊겼는지 식별하여 즉시 종료 판정에 활용.
 * CARROT/PLUM/MIRROR와 동일 패턴.
 */
@Component
public class BubbleBoomSessionRegistry {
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
