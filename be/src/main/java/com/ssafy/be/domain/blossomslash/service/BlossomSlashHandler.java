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
    // MATCH_START_DELAY_SECONDS(7s) 짝 — anti-stall이 게임 종료 후 발화되도록 보장
    private static final int FORCE_END_BUFFER_SECONDS = 7;
    private static final int FINAL_RESULT_HOLD_SECONDS = 7;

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
            // 게임 자체 최종 결과 카드를 7초 보여준 뒤 누적 점수 화면(GAME_INTERMEDIATE_RANK)으로 진행
            roomScheduler.scheduleTask(
                    room.roomId(),
                    FINAL_RESULT_HOLD_SECONDS,
                    () -> eventPublisher.publishEvent(new GameEndedEvent(room.roomId()))
            );
        }
    }
}
