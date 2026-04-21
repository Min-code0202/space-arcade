package com.ssafy.be.domain.game.service;

import com.ssafy.be.domain.game.entity.Game;
import com.ssafy.be.domain.game.dto.response.GameStartResponse;
import com.ssafy.be.domain.game.exception.GameErrorType;
import com.ssafy.be.domain.game.repository.GameRepository;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.model.type.RoomStatus;
import com.ssafy.be.domain.room.repository.RoomGamesRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;

import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.GAME_START;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.MINI_GAME_START;

@RequiredArgsConstructor
@Service
public class GamePlayService {
    private final RoomRepository roomRepository;
    private final RoomGamesRepository roomGamesRepository;
    private final GameRepository gameRepository;

    public RoomPublishTask startGame(String roomId, Long userId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));

        validateHostUser(userId, room);
        validateWaitingState(room);

        // 방 상태 진행중으로 변경, startedAt 설정
        roomRepository.updateStatus(roomId, RoomStatus.PLAYING);
        roomRepository.updateStartedAt(roomId, LocalDateTime.now());

        return RoomPublishTask.of(BROADCAST, GAME_START, roomId, userId, null);
    }

    public RoomPublishTask startMiniGame(String roomId, Long userId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));

        validateHostUser(userId, room);
        validateWaitingState(room);

        int nextGameIndex = room.currentGameIndex() + 1;
        validateNextGameIndex(room, nextGameIndex);

        Long gameId = roomGamesRepository.findByIndex(roomId, nextGameIndex)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_GAME_INDEX_NOT_FOUND));

        Game game = gameRepository.findById(gameId)
                .orElseThrow(() -> new BusinessException(GameErrorType.GAME_NOT_FOUND));

        // 현재 게임 인덱스 변경
        roomRepository.updateCurrentGameIndex(roomId, nextGameIndex);

        LocalDateTime serverNow = LocalDateTime.now();

        return RoomPublishTask.of(
                BROADCAST,
                MINI_GAME_START,
                roomId,
                userId,
                GameStartResponse.of(game, nextGameIndex, room.gameCount(), serverNow, serverNow)
        );
    }

    private void validateHostUser(Long userId, Room room) {
        if (!room.isHost(userId)) {
            throw new BusinessException(RoomErrorType.ROOM_EVENT_FORBIDDEN);
        }
    }

    private void validateWaitingState(Room room) {
        if (!room.isWaiting()) {
            throw new BusinessException(RoomErrorType.ROOM_NOT_WAITING);
        }
    }

    private void validateNextGameIndex(Room room, int nextGameIndex) {
        if (room.isGameIndexEnded(nextGameIndex)) {
            throw new BusinessException(RoomErrorType.ROOM_GAME_INDEX_ENDED);
        }
    }
}
