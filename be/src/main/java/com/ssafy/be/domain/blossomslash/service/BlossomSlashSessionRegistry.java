package com.ssafy.be.domain.blossomslash.service;

import org.springframework.stereotype.Component;

import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class BlossomSlashSessionRegistry {
    private final ConcurrentHashMap<String, SessionBinding> bindingsBySessionId = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Set<String>> sessionsByRoomNickname = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Set<String>> sessionsByRoom = new ConcurrentHashMap<>();

    public void bind(String sessionId, String roomId, String nickname) {
        if (sessionId == null || sessionId.isBlank() || roomId == null || roomId.isBlank() || nickname == null || nickname.isBlank()) {
            return;
        }

        SessionBinding previousBinding = bindingsBySessionId.put(sessionId, new SessionBinding(roomId, nickname));
        if (previousBinding != null) {
            removeFromIndexes(sessionId, previousBinding);
        }

        sessionsByRoomNickname.computeIfAbsent(roomNicknameKey(roomId, nickname), ignored -> ConcurrentHashMap.newKeySet())
                .add(sessionId);
        sessionsByRoom.computeIfAbsent(roomId, ignored -> ConcurrentHashMap.newKeySet())
                .add(sessionId);
    }

    public SessionBinding find(String sessionId) {
        return bindingsBySessionId.get(sessionId);
    }

    public SessionBinding remove(String sessionId) {
        if (sessionId == null || sessionId.isBlank()) {
            return null;
        }

        SessionBinding binding = bindingsBySessionId.remove(sessionId);
        if (binding == null) {
            return null;
        }

        removeFromIndexes(sessionId, binding);
        return binding;
    }

    public boolean hasActiveSession(String roomId, String nickname) {
        Set<String> sessions = sessionsByRoomNickname.get(roomNicknameKey(roomId, nickname));
        return sessions != null && !sessions.isEmpty();
    }

    public boolean hasAnySession(String roomId) {
        Set<String> sessions = sessionsByRoom.get(roomId);
        return sessions != null && !sessions.isEmpty();
    }

    public Set<String> findSessionIds(String roomId, String nickname) {
        Set<String> sessions = sessionsByRoomNickname.get(roomNicknameKey(roomId, nickname));
        if (sessions == null || sessions.isEmpty()) {
            return Collections.emptySet();
        }
        return Collections.unmodifiableSet(new HashSet<>(sessions));
    }

    private void removeFromIndexes(String sessionId, SessionBinding binding) {
        Set<String> roomNicknameSessions = sessionsByRoomNickname.get(roomNicknameKey(binding.roomId(), binding.nickname()));
        if (roomNicknameSessions != null) {
            roomNicknameSessions.remove(sessionId);
            if (roomNicknameSessions.isEmpty()) {
                sessionsByRoomNickname.remove(roomNicknameKey(binding.roomId(), binding.nickname()));
            }
        }

        Set<String> roomSessions = sessionsByRoom.get(binding.roomId());
        if (roomSessions != null) {
            roomSessions.remove(sessionId);
            if (roomSessions.isEmpty()) {
                sessionsByRoom.remove(binding.roomId());
            }
        }
    }

    private String roomNicknameKey(String roomId, String nickname) {
        return roomId + ":" + nickname;
    }

    public record SessionBinding(
            String roomId,
            String nickname
    ) {
    }
}
