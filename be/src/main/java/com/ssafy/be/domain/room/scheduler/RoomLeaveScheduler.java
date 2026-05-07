package com.ssafy.be.domain.room.scheduler;

import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/**
 * 대기방 disconnect 후 grace period 동안 leave 처리를 지연 실행한다.
 * 새로고침처럼 같은 userId가 곧바로 재연결하는 케이스를 위해 cancel 가능.
 *
 * 키는 userId — 한 사용자는 한 방에만 참가할 수 있으므로(검증: validateAlreadyJoined)
 * userId 단위로 grace period를 추적하면 충분하다.
 */
@Service
public class RoomLeaveScheduler {
    private final ScheduledExecutorService scheduler = Executors.newScheduledThreadPool(2);
    private final Map<Long, ScheduledFuture<?>> pendingByUserId = new ConcurrentHashMap<>();

    public void schedule(Long userId, int delaySeconds, Runnable task) {
        cancel(userId);

        ScheduledFuture<?> future = scheduler.schedule(
                () -> {
                    try {
                        task.run();
                    } finally {
                        pendingByUserId.remove(userId);
                    }
                },
                delaySeconds,
                TimeUnit.SECONDS
        );

        pendingByUserId.put(userId, future);
    }

    public boolean cancel(Long userId) {
        ScheduledFuture<?> future = pendingByUserId.remove(userId);
        if (future != null && !future.isDone()) {
            return future.cancel(false);
        }
        return false;
    }
}
