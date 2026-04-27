package com.ssafy.be.domain.bulletdodge.service;

import com.ssafy.be.domain.bulletdodge.domain.model.BulletDodgeSession;
import com.ssafy.be.domain.bulletdodge.exception.BulletDodgeErrorType;
import com.ssafy.be.global.exception.BusinessException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * 메모리 기반 세션 저장소.
 *
 * [왜 별도 컴포넌트?]
 *   Service에서 직접 ConcurrentMap을 들지 않고 분리:
 *   - 저장소 교체 가능성 (Redis로 옮길 일 생기면 여기만 바뀜)
 *   - 테스트 시 모킹 포인트
 *
 * [라이프사이클]
 *   create() → service가 게임 시작 시 호출
 *   get()    → 메시지 수신마다 호출
 *   remove() → 라운드 종료 시 호출 (메모리 누수 방지)
 */
@Slf4j
@Component
public class BulletDodgeSessionManager {

    private final ConcurrentMap<String, BulletDodgeSession> sessions = new ConcurrentHashMap<>();

    /**
     * @return 새로 생성된 세션. 같은 sessionId가 이미 있었다면 IllegalStateException.
     */
    public BulletDodgeSession create(BulletDodgeSession session) {
        BulletDodgeSession existing = sessions.putIfAbsent(session.sessionId(), session);
        if (existing != null) {
            throw new BusinessException(BulletDodgeErrorType.SESSION_ALREADY_EXISTS);
        }
        log.info("BulletDodge 세션 생성: {} (예상 {}명)", session.sessionId(), session.expectedParticipantCount());
        return session;
    }

    public Optional<BulletDodgeSession> find(String sessionId) {
        return Optional.ofNullable(sessions.get(sessionId));
    }

    /** 라운드 종료 시 명시적 정리. */
    public Optional<BulletDodgeSession> remove(String sessionId) {
        BulletDodgeSession removed = sessions.remove(sessionId);
        if (removed != null) {
            log.info("BulletDodge 세션 제거: {}", sessionId);
        }
        return Optional.ofNullable(removed);
    }

    /** 활성 세션 개수 (모니터링/메트릭용). */
    public int activeCount() {
        return sessions.size();
    }
}
