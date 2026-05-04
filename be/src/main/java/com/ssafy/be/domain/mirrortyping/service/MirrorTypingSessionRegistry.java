package com.ssafy.be.domain.mirrortyping.service;

import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * MIRROR_TYPING 게임의 WebSocket sessionId ↔ (roomId, userId) 바인딩 레지스트리.
 *
 * 메시지 진입점에서 bind 호출하여 sessionId를 등록하고,
 * SessionDisconnectEvent 수신 시 remove로 binding을 조회하여 disconnect 처리에 사용한다.
 * CARROT/PLUM/DASH/HEXAGON과 동일 패턴.
 */
@Component
public class MirrorTypingSessionRegistry {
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
