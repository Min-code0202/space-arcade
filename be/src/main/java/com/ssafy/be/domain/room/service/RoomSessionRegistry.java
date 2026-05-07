package com.ssafy.be.domain.room.service;

import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 대기방 STOMP sessionId ↔ (roomId, userId) 바인딩.
 * disconnect 시 어떤 사용자가 어느 방에 있었는지 알아내고,
 * 멀티탭 케이스에 동일 (roomId, userId)에 대한 다른 활성 세션 존재 여부를 확인하기 위해 사용한다.
 */
@Component
public class RoomSessionRegistry {
    private final ConcurrentHashMap<String, SessionBinding> bindingsBySessionId = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Set<String>> sessionsByRoomUser = new ConcurrentHashMap<>();

    public void bind(String sessionId, String roomId, Long userId) {
        if (sessionId == null || sessionId.isBlank()) {
            return;
        }

        SessionBinding previous = bindingsBySessionId.put(sessionId, new SessionBinding(roomId, userId));
        if (previous != null && (!previous.roomId().equals(roomId) || !previous.userId().equals(userId))) {
            // sessionId가 다른 (roomId, userId)에 묶여있던 경우 정리
            removeFromRoomUserIndex(previous, sessionId);
        }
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

        removeFromRoomUserIndex(binding, sessionId);
        return binding;
    }

    public boolean hasActiveSession(String roomId, Long userId) {
        Set<String> sessions = sessionsByRoomUser.get(roomUserKey(roomId, userId));
        return sessions != null && !sessions.isEmpty();
    }

    private void removeFromRoomUserIndex(SessionBinding binding, String sessionId) {
        String key = roomUserKey(binding.roomId(), binding.userId());
        Set<String> sessions = sessionsByRoomUser.get(key);
        if (sessions != null) {
            sessions.remove(sessionId);
            if (sessions.isEmpty()) {
                sessionsByRoomUser.remove(key);
            }
        }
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
