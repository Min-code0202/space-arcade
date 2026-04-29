package com.ssafy.be.domain.carrotraid.service;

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
public class CarrotRaidHandler implements GameHandler {
    // 6s ready + 25s phase1 + 6s transition + 25s phase2 = 62s
    private static final int GAME_DURATION_SECONDS = 62;
    private static final int FORCE_END_BUFFER_SECONDS = 8;
    private static final int FINAL_RESULT_HOLD_SECONDS = 7;

    private final RoomScheduler roomScheduler;
    private final ApplicationEventPublisher eventPublisher;
    private final CarrotRaidSocketService carrotRaidSocketService;

    @Override
    public GameType getType() {
        return GameType.CARROT_RAID;
    }

    @Override
    public void init(Room room) {
        carrotRaidSocketService.initializeMatch(room);
    }

    @Override
    public void start(Room room) {
        carrotRaidSocketService.startMatch(room);
        roomScheduler.scheduleTask(
                room.roomId(),
                GAME_DURATION_SECONDS + FORCE_END_BUFFER_SECONDS,
                () -> end(room)
        );
    }

    @Override
    public void end(Room room) {
        if (carrotRaidSocketService.finalizeMatch(room)) {
            // 게임 자체 최종 결과 카드를 7초 보여준 뒤 누적 점수 화면(GAME_INTERMEDIATE_RANK)으로 진행
            roomScheduler.scheduleTask(
                    room.roomId(),
                    FINAL_RESULT_HOLD_SECONDS,
                    () -> eventPublisher.publishEvent(new GameEndedEvent(room.roomId()))
            );
        }
    }
}
