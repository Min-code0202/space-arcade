package com.ssafy.be.domain.game.service;

import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.model.type.RoomStatus;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;

import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.GAME_START;

@RequiredArgsConstructor
@Service
public class GameFlowService {
    private final MiniGameService miniGameService;
    private final RoomRepository roomRepository;
    private final RoomScheduler roomScheduler;
    private final RoomPublisher roomPublisher;

    public RoomPublishTask startGame(String roomId, Long userId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));

        validateHostUser(userId, room);
        validateWaitingState(room);

        // 방 상태 진행중으로 변경, startedAt 설정
        roomRepository.updateStatus(roomId, RoomStatus.PLAYING);
        roomRepository.updateStartedAt(roomId, LocalDateTime.now());

        // 미니게임 시작 예약
        roomScheduler.scheduleTask(
                roomId,
                3,
                () -> roomPublisher.publish(miniGameService.startMiniGame(roomId))
        );

        return RoomPublishTask.of(BROADCAST, GAME_START, roomId, userId, null);
    }

    private void validateWaitingState(Room room) {
        if (!room.isWaiting()) {
            throw new BusinessException(RoomErrorType.ROOM_NOT_WAITING);
        }
    }

    private void validateHostUser(Long userId, Room room) {
        if (!room.isHost(userId)) {
            throw new BusinessException(RoomErrorType.ROOM_EVENT_FORBIDDEN);
        }
    }
}
