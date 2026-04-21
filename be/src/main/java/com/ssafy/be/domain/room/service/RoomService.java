package com.ssafy.be.domain.room.service;

import com.ssafy.be.domain.game.entity.Game;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.exception.GameErrorType;
import com.ssafy.be.domain.game.repository.GameRepository;
import com.ssafy.be.domain.room.dto.request.RoomCreateRequest;
import com.ssafy.be.domain.room.dto.response.RoomCreateResponse;
import com.ssafy.be.domain.room.dto.response.RoomListResponse;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Participant;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomGamesRepository;
import com.ssafy.be.domain.room.repository.RoomParticipantRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.global.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collections;
import java.util.List;
import java.util.UUID;


@RequiredArgsConstructor
@Service
public class RoomService {
    private final RoomRepository roomRepository;
    private final RoomGamesRepository roomGamesRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final GameRepository gameRepository;

    public RoomCreateResponse createRoom(RoomCreateRequest request, Long userId) {
        List<Long> gameIds = gameRepository.findAllIds();

        // 게임 개수 유효성 검증
        if (request.gameCount() <= 1 || request.gameCount() > gameIds.size()) {
            throw new BusinessException(RoomErrorType.INVALID_GAME_COUNT);
        }

        // room 정보 저장
        String roomId = UUID.randomUUID().toString();
        Room room = request.toEntity(roomId, userId);
        roomRepository.save(roomId, room);

        // 게임 랜덤 배정
        Collections.shuffle(gameIds);
        List<Long> selectedIds = gameIds.subList(0, request.gameCount());
        roomGamesRepository.save(roomId, selectedIds);

        return RoomCreateResponse.of(roomId);
    }

    @Transactional(readOnly = true)
    public List<RoomListResponse> getAllRooms() {
        return roomRepository.findAll().stream()
                .map(room -> {
                    // 예상 시간 계산
                    List<Long> gameIds = roomGamesRepository.findAll(room.roomId());

                    int estimatedSeconds = gameRepository.findAllById(gameIds).stream()
                            .mapToInt(Game::getEstimatedSeconds)
                            .sum();

                    return RoomListResponse.of(room, estimatedSeconds);
                }).toList();
    }

    public void joinRoom(String roomId, Long userId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));

        // 방 상태가 대기중인지 확인
        if (!room.isWaiting()) {
            throw new BusinessException(RoomErrorType.ROOM_NOT_WAITING);
        }

        // 이미 참가한 방인지
        if (roomParticipantRepository.existsBy(roomId, userId)) {
            throw new BusinessException(RoomErrorType.ALREADY_JOINED_ROOM);
        }

        // 방 인원이 모두 찼는지 확인 TODO: 락 걸기
        if (room.isMaxParticipantCount()) {
            throw new BusinessException(RoomErrorType.ROOM_FULL);
        }

        // 참여자 정보 저장
        Participant participant = Participant.create(userId);
        roomParticipantRepository.save(roomId, userId, participant);

        // 참여자수 증가
        roomRepository.updateParticipantCount(roomId, room.participantCount() + 1);
    }

    @Transactional(readOnly = true)
    public GameType getCurrentGame(String roomId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));

        Long gameId = roomGamesRepository.findByIndex(roomId, room.currentGameIndex())
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_GAME_INDEX_NOT_FOUND));

        Game game = gameRepository.findById(gameId)
                .orElseThrow(() -> new BusinessException(GameErrorType.GAME_NOT_FOUND));

        return game.getType();
    }
}
