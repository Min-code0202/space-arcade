package com.ssafy.be.domain.elementclash.service;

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
public class ElementClashHandler implements GameHandler {
    // 60s 단일 페이즈 게임 (FE useElementClashGame.GAME_DURATION 60s와 일치).
    private static final int GAME_DURATION_SECONDS = 60;
    // scheduledStartAt 도달 후 게임 진행 + 마지막 제출 grace.
    private static final int FORCE_END_BUFFER_SECONDS = 7;
    private static final int FINAL_RESULT_HOLD_SECONDS = 7;

    private final RoomScheduler roomScheduler;
    private final ApplicationEventPublisher eventPublisher;
    private final ElementClashSocketService elementClashSocketService;

    @Override
    public GameType getType() {
        return GameType.ELEMENT_CLASH;
    }

    @Override
    public void init(Room room) {
        elementClashSocketService.initializePlayers(room);
    }

    @Override
    public void start(Room room, long scheduledStartAt) {
        elementClashSocketService.startMatch(room, scheduledStartAt);
        // 강제 종료 스케줄: scheduledStartAt 도달까지의 잔여 시간 + 게임 진행 + 여유.
        long remainingUntilStartMs = Math.max(0L, scheduledStartAt - System.currentTimeMillis());
        int forceEndDelaySec = (int) Math.ceil(remainingUntilStartMs / 1000.0)
                + GAME_DURATION_SECONDS
                + FORCE_END_BUFFER_SECONDS;
        roomScheduler.scheduleTask(room.roomId(), forceEndDelaySec, () -> end(room));
    }

    @Override
    public void end(Room room) {
        if (elementClashSocketService.finalizeMatch(room)) {
            // 게임 자체 최종 결과 카드를 7초 보여준 뒤 누적 점수 화면(GAME_INTERMEDIATE_RANK)으로 진행
            roomScheduler.scheduleTask(
                    room.roomId(),
                    FINAL_RESULT_HOLD_SECONDS,
                    () -> eventPublisher.publishEvent(new GameEndedEvent(room.roomId()))
            );
        }
    }

    @Override
    public boolean handleResync(String roomId, Long userId) {
        return elementClashSocketService.publishStartPrivateForResync(roomId, userId);
    }
}
