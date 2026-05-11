package com.ssafy.be.domain.drilldown.service;

import com.ssafy.be.domain.drilldown.domain.model.DrillDownSession;
import com.ssafy.be.domain.drilldown.exception.DrillDownErrorType;
import com.ssafy.be.global.exception.BusinessException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * 메모리 기반 드릴 다운 세션 저장소.
 *
 * 분리 이유 / 라이프사이클은 BulletDodgeSessionManager 주석 참고.
 */
@Slf4j
@Component
public class DrillDownSessionManager {

    private final ConcurrentMap<String, DrillDownSession> sessions = new ConcurrentHashMap<>();

    public DrillDownSession create(DrillDownSession session) {
        DrillDownSession existing = sessions.putIfAbsent(session.sessionId(), session);
        if (existing != null) {
            throw new BusinessException(DrillDownErrorType.SESSION_ALREADY_EXISTS);
        }
        log.info("DrillDown 세션 생성: {} (예상 {}명)", session.sessionId(), session.expectedParticipantCount());
        return session;
    }

    public Optional<DrillDownSession> find(String sessionId) {
        return Optional.ofNullable(sessions.get(sessionId));
    }

    public Optional<DrillDownSession> remove(String sessionId) {
        DrillDownSession removed = sessions.remove(sessionId);
        if (removed != null) {
            log.info("DrillDown 세션 제거: {}", sessionId);
        }
        return Optional.ofNullable(removed);
    }

    public int activeCount() {
        return sessions.size();
    }
}
