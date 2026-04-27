package com.ssafy.be.domain.room.scheduler;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.concurrent.*;

@RequiredArgsConstructor
@Service
public class RoomScheduler {
    private final ScheduledExecutorService scheduler = Executors.newScheduledThreadPool(10);
    private final Map<String, ScheduledFuture<?>> scheduledTask = new ConcurrentHashMap<>();

    public void scheduleTask(String roomId, int delaySeconds, Runnable task) {
        cancelScheduledTask(roomId);  // 이미 예약된 작업이 있다면 취소 (중복 방지)

        ScheduledFuture<?> schedule = scheduler.schedule(
                () -> {
                    task.run();
                    scheduledTask.remove(roomId);
                },
                delaySeconds,
                TimeUnit.SECONDS
        );

        scheduledTask.put(roomId, schedule);
    }

    public boolean cancelScheduledTask(String roomId) {
        ScheduledFuture<?> schedule = scheduledTask.remove(roomId);

        if (schedule != null && !schedule.isDone()) {
            return schedule.cancel(false);
        }

        return false;
    }
}
