package com.ssafy.be.domain.blossomslash.service;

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
public class BlossomSlashHandler implements GameHandler {
    private static final int GAME_DURATION_SECONDS = 60;
    private static final int FORCE_END_BUFFER_SECONDS = 5;

    private final RoomScheduler roomScheduler;
    private final ApplicationEventPublisher eventPublisher;
    private final BlossomSlashSocketService blossomSlashSocketService;

    @Override
    public GameType getType() {
        return GameType.PLUM_BLOSSOM_SLASH;
    }

    @Override
    public void init(Room room) {
        blossomSlashSocketService.initializeMatch(room);
    }

    @Override
    public void start(Room room) {
        blossomSlashSocketService.startMatch(room);
        roomScheduler.scheduleTask(
                room.roomId(),
                GAME_DURATION_SECONDS + FORCE_END_BUFFER_SECONDS,
                () -> end(room)
        );
    }

    @Override
    public void end(Room room) {
        if (blossomSlashSocketService.finalizeMatch(room)) {
            eventPublisher.publishEvent(new GameEndedEvent(room.roomId()));
        }
    }
}
