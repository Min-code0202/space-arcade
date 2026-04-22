package com.ssafy.be.domain.game.service;

import com.ssafy.be.domain.game.dto.response.GameStartResponse;
import com.ssafy.be.domain.game.entity.Game;
import com.ssafy.be.domain.game.exception.GameErrorType;
import com.ssafy.be.domain.game.repository.GameRepository;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomGamesRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.domain.room.scheduler.RoomScheduler;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;


import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.MINI_GAME_START;

/**
 * 각 게임 흐름 제어 서비스
 */
@RequiredArgsConstructor
@Service
public class GameService {
    private final RoomRepository roomRepository;
    private final RoomGamesRepository roomGamesRepository;
    private final GameRepository gameRepository;
    private final GameFlowRouter gameFlowRouter;
    private final RoomScheduler roomScheduler;

    public RoomPublishTask startGame(String roomId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));

        validatePlayingState(room);

        int nextGameIndex = room.currentGameIndex() + 1;
        validateNextGameIndex(room, nextGameIndex);

        Long gameId = roomGamesRepository.findByIndex(roomId, nextGameIndex)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_GAME_INDEX_NOT_FOUND));

        Game game = gameRepository.findById(gameId)
                .orElseThrow(() -> new BusinessException(GameErrorType.GAME_NOT_FOUND));

        // 현재 게임 인덱스 변경
        roomRepository.updateCurrentGameIndex(roomId, nextGameIndex);

        // 미니게임 얘약
        roomScheduler.scheduleTask(
                roomId,
                3,
                () -> gameFlowRouter.start(roomId, game.getType())
        );

        return RoomPublishTask.of(
                BROADCAST,
                MINI_GAME_START,
                roomId,
                null,
                GameStartResponse.of(game, nextGameIndex, room.gameCount())
        );
    }

    private void validateNextGameIndex(Room room, int nextGameIndex) {
        if (room.isGameIndexEnded(nextGameIndex)) {
            throw new BusinessException(RoomErrorType.ROOM_GAME_INDEX_ENDED);
        }
    }

    private void validatePlayingState(Room room) {
        if (!room.isPlaying()) {
            throw new BusinessException(RoomErrorType.ROOM_NOT_PLAYING);
        }
    }
}
