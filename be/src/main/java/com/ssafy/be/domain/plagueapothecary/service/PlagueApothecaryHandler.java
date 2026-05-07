package com.ssafy.be.domain.plagueapothecary.service;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.event.GameEndedEvent;
import com.ssafy.be.domain.game.service.GameHandler;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.scheduler.RoomScheduler;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;

@Slf4j
@Service
@RequiredArgsConstructor
public class PlagueApothecaryHandler implements GameHandler {
    private static final int GAME_DURATION_SECONDS = 60;
    private static final int FORCE_END_BUFFER_SECONDS = 7;
    private static final int FINAL_RESULT_HOLD_SECONDS = 7;

    private final RoomScheduler roomScheduler;
    private final ApplicationEventPublisher eventPublisher;
    private final PlagueApothecarySocketService plagueApothecarySocketService;

    @Override
    public GameType getType() {
        return GameType.PLAGUE_APOTHECARY;
    }

    @Override
    public void init(Room room) {
        plagueApothecarySocketService.initializePlayers(room);
    }

    @Override
    public void start(Room room, long scheduledStartAt) {
        plagueApothecarySocketService.startMatch(room, scheduledStartAt);
        long remainingUntilStartMs = Math.max(0L, scheduledStartAt - System.currentTimeMillis());
        int forceEndDelaySec = (int) Math.ceil(remainingUntilStartMs / 1000.0)
                + GAME_DURATION_SECONDS
                + FORCE_END_BUFFER_SECONDS;
        roomScheduler.scheduleTask(room.roomId(), forceEndDelaySec, () -> end(room));
    }

    @Override
    public void end(Room room) {
        if (plagueApothecarySocketService.finalizeMatch(room)) {
            roomScheduler.scheduleTask(
                    room.roomId(),
                    FINAL_RESULT_HOLD_SECONDS,
                    () -> eventPublisher.publishEvent(new GameEndedEvent(room.roomId()))
            );
        }
    }

    @Override
    public boolean handleResync(String roomId, Long userId) {
        return plagueApothecarySocketService.publishStartPrivateForResync(roomId, userId);
    }
}
