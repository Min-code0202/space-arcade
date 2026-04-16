package com.ssafy.be.domain.room.service;

import com.ssafy.be.domain.room.dto.request.RoomCreateRequest;
import com.ssafy.be.domain.room.dto.response.RoomCreateResponse;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.global.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.UUID;

@RequiredArgsConstructor
@Service
public class RoomService {
    private final RoomRepository roomRepository;

    public RoomCreateResponse createRoom(RoomCreateRequest request, Long userId) {
        if (request.gameCount() <= 0) { // TODO: 조건 추가 -> 전체 게임 개수보다 작거나 같아야함
            throw new BusinessException(RoomErrorType.INVALID_GAME_COUNT);
        }

        String roomId = UUID.randomUUID().toString();
        Room room = request.toEntity(userId);

        roomRepository.save(roomId, room);

        // TODO: 게임 랜덤 배정

        return RoomCreateResponse.of(roomId);
    }
}
