package com.ssafy.be.domain.dev.controller;

import com.ssafy.be.domain.dev.dto.request.SetRoomGamesRequest;
import com.ssafy.be.domain.game.entity.Game;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.exception.GameErrorType;
import com.ssafy.be.domain.game.repository.GameRepository;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomGamesRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.global.response.success.SuccessResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.List;

/**
 * dev 전용 엔드포인트 — 게임 목록 교체 등 디버깅/테스트 편의 기능.
 *
 * [활성화 조건]
 *   `dev.endpoints.enabled=true` (환경 변수 DEV_ENDPOINTS_ENABLED=true).
 *   prod 배포 시 false로 두면 빈이 안 만들어져 엔드포인트 자체가 미존재.
 *
 * [인증]
 *   SecurityConfig의 anyRequest().authenticated() 적용 — JWT 쿠키 필요.
 *   브라우저 콘솔에서 호출 시 자동으로 쿠키 동봉됨.
 */
@Slf4j
@RestController
@RequestMapping("/api/v1/dev")
@RequiredArgsConstructor
@ConditionalOnProperty(name = "dev.endpoints.enabled", havingValue = "true")
public class DevController {

    private final RoomRepository roomRepository;
    private final RoomGamesRepository roomGamesRepository;
    private final GameRepository gameRepository;

    /**
     * 방의 게임 목록을 주어진 GameType 시퀀스로 교체.
     * - 방 상태가 WAITING이 아니면 거부 (이미 시작된 방 수정은 race 위험)
     * - gameCount 자동 갱신, currentGameIndex -1로 리셋
     */
    @PostMapping("/rooms/{roomId}/games")
    public ResponseEntity<?> setRoomGames(
            @PathVariable String roomId,
            @RequestBody @Valid SetRoomGamesRequest request
    ) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));
        if (!room.isWaiting()) {
            throw new BusinessException(RoomErrorType.ROOM_NOT_WAITING);
        }

        List<Long> gameIds = new ArrayList<>(request.gameTypes().size());
        for (String typeName : request.gameTypes()) {
            GameType type;
            try {
                type = GameType.valueOf(typeName);
            } catch (IllegalArgumentException e) {
                throw new BusinessException(GameErrorType.GAME_NOT_FOUND);
            }
            Game game = gameRepository.findFirstByType(type)
                    .orElseThrow(() -> new BusinessException(GameErrorType.GAME_NOT_FOUND));
            gameIds.add(game.getId());
        }

        roomGamesRepository.delete(roomId);
        roomGamesRepository.save(roomId, gameIds);
        roomRepository.updateGameCount(roomId, gameIds.size());
        roomRepository.updateCurrentGameIndex(roomId, -1);

        log.info("[DEV] 방 게임 교체 room={} games={}", roomId, request.gameTypes());
        return ResponseEntity.ok(SuccessResponse.ok());
    }
}
