package com.ssafy.be.domain.room.service;

import com.ssafy.be.domain.game.entity.Game;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.repository.GameRepository;
import com.ssafy.be.domain.room.dto.request.RoomCreateRequest;
import com.ssafy.be.domain.room.dto.response.*;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Participant;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.model.type.RoomVisibility;
import com.ssafy.be.domain.room.entity.RoomLog;
import com.ssafy.be.domain.room.repository.RoomGamesRepository;
import com.ssafy.be.domain.room.repository.RoomListRepository;
import com.ssafy.be.domain.room.repository.RoomLogRepository;
import com.ssafy.be.domain.room.repository.RoomMetricsRepository;
import com.ssafy.be.domain.room.repository.RoomParticipantOrderRepository;
import com.ssafy.be.domain.room.repository.RoomParticipantRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.domain.room.repository.RoomTotalScoreRepository;
import com.ssafy.be.domain.user.exception.UserErrorType;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.type.DestType;


import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.*;

import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.*;

@RequiredArgsConstructor
@Service
public class RoomService {
    /**
     * 시연용 — 방 제목 맨 앞에 [DEMO:GAME1,GAME2,...] 형태로 GameType을 적으면 그 순서대로 게임이 잠긴다.
     * 예: "[DEMO:DRAWING,BUBBLE_BOOM,FROG_HOP] 시연방"
     * 대소문자 무시. 공백 허용. 접두어 없으면 기존 랜덤 동작.
     */
    private static final Pattern DEMO_GAMES_PATTERN = Pattern.compile(
            "^\\s*\\[DEMO:([^\\]]+)]", Pattern.CASE_INSENSITIVE);

    private final RoomRepository roomRepository;
    private final RoomListRepository roomListRepository;
    private final RoomGamesRepository roomGamesRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final RoomParticipantOrderRepository roomParticipantOrderRepository;
    private final RoomTotalScoreRepository roomTotalScoreRepository;
    private final RoomMetricsRepository roomMetricsRepository;
    private final RoomLogRepository roomLogRepository;
    private final GuestRepository guestRepository;
    private final GameRepository gameRepository;
    private final RoomPinGenerator roomPinGenerator;
    private final RoomGameDataCleaner roomGameDataCleaner;

    public RoomCreateResponse createRoom(RoomCreateRequest request, Long userId) {
        List<Long> gameIds = gameRepository.findAllIds();

        // 방 길이 검증
        validateRoomTitleLength(request);

        validateDuplicateRoomTitle(request.title());

        // 게임 개수 검증
        validateGameCount(request, gameIds);

        // [DEMO:...] 사용 시 게임 ID는 모든 Redis save 이전에 미리 검증/확정한다.
        // saves 이후 throw하면 orphan 방 데이터가 남아서.
        List<Long> demoGameIds = resolveDemoFixedGameIds(request.title());
        if (demoGameIds != null && demoGameIds.size() != request.gameCount()) {
            throw new BusinessException(RoomErrorType.DEMO_COUNT_MISMATCH);
        }

        String roomId = UUID.randomUUID().toString();
        RoomVisibility visibility = request.visibility() != null ? request.visibility() : RoomVisibility.PUBLIC;
        String invitePin = roomPinGenerator.generate();
        Room room = request.toEntity(roomId, userId, invitePin, visibility);
        roomRepository.save(roomId, room);
        roomListRepository.save(roomId);

        List<Long> selectedIds;
        if (demoGameIds != null) {
            selectedIds = demoGameIds;
        } else {
            Collections.shuffle(gameIds);
            selectedIds = gameIds.subList(0, request.gameCount());
        }
        roomGamesRepository.save(roomId, selectedIds);

        return RoomCreateResponse.of(roomId);
    }

    /**
     * 방 제목에 [DEMO:GAME1,GAME2,...] 접두어가 있으면 그 GameType 순서대로 ID 리스트 반환.
     * 접두어 없으면 null(랜덤 동작).
     *
     * 호출자에서 리스트 사이즈와 request.gameCount() 일치 여부를 추가 검증해야 함
     * (DEMO_COUNT_MISMATCH). 잘못된 GameType 이름 / DB 미존재 시 BusinessException(400) —
     * 시연 중 조용히 랜덤으로 폴백되는 사고 방지.
     */
    private List<Long> resolveDemoFixedGameIds(String title) {
        if (title == null) return null;
        Matcher m = DEMO_GAMES_PATTERN.matcher(title);
        if (!m.find()) return null;

        String csv = m.group(1);
        List<Long> result = new ArrayList<>();
        for (String raw : csv.split(",")) {
            String name = raw.trim().toUpperCase(Locale.ROOT);
            if (name.isEmpty()) continue;
            GameType type;
            try {
                type = GameType.valueOf(name);
            } catch (IllegalArgumentException e) {
                throw new BusinessException(RoomErrorType.INVALID_DEMO_GAMES);
            }
            Game game = gameRepository.findFirstByType(type)
                    .orElseThrow(() -> new BusinessException(RoomErrorType.INVALID_DEMO_GAMES));
            result.add(game.getId());
        }
        return result.isEmpty() ? null : result;
    }

    @Transactional(readOnly = true)
    public List<RoomListResponse> getAllRooms() {
        return roomListRepository.findAll().stream()
                .map(roomRepository::findById)
                .flatMap(Optional::stream)
                .map(room -> {
                    List<Long> gameIds = roomGamesRepository.findAll(room.roomId());

                    int estimatedSeconds = gameRepository.findAllById(gameIds).stream()
                            .mapToInt(Game::getEstimatedSeconds)
                            .sum();

                    return RoomListResponse.of(room, estimatedSeconds);
                }).toList();
    }

    public RoomPublishTask joinRoom(String roomId, Long userId, String pin) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));

        Guest guest = guestRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(UserErrorType.USER_NOT_FOUND));

        // 이미 참가 중이면 핀 없이 재요청해도 성공(ROOM_005) — 목록에서 핀 입장 후 대기실이 다시 POST하는 케이스.
        validateAlreadyJoined(roomId, userId);

        validateGuestPinIfPrivate(room, userId, pin);

        // 방 검증
        validateRoomWaiting(room);

        validateRoomFull(room);

        // 참가자 정보 저장
        Participant participant = Participant.create(userId);
        roomParticipantRepository.save(roomId, userId, participant);
        roomParticipantOrderRepository.save(roomId, userId);

        // 참가자수 증가
        int updatedParticipantCount = room.participantCount() + 1;
        roomRepository.updateParticipantCount(roomId, updatedParticipantCount);

        // 로그 메트릭(누적/고유/최대) — clearRoom 시 DB로 flush 됨
        roomMetricsRepository.incrementJoinCount(roomId);
        roomMetricsRepository.addUniqueUser(roomId, userId);
        roomMetricsRepository.updateMaxConcurrent(roomId, updatedParticipantCount);

        RoomJoinResponse response = RoomJoinResponse.of(guest.nickname(), updatedParticipantCount);
        return RoomPublishTask.of(DestType.BROADCAST, ROOM_JOIN, roomId, userId, response);
    }

    @Transactional(readOnly = true)
    public RoomPublishTask syncRoom(String roomId, Long userId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));

        Guest host = guestRepository.findById(room.hostId())
                .orElseThrow(() -> new BusinessException(UserErrorType.USER_NOT_FOUND));

        List<String> participantNicknames = roomParticipantRepository.findAll(roomId).stream()
                .map(participant -> guestRepository.findById(participant.userId())
                        .map(Guest::nickname)
                        .orElse(null)
                ).toList();

        RoomSyncResponse response = RoomSyncResponse.of(room, host.nickname(), participantNicknames);
        return RoomPublishTask.of(DestType.PRIVATE, ROOM_SYNC, roomId, userId, response);
    }

    public List<RoomPublishTask> leaveRoom(String roomId, long userId) {
        // 멱등성: grace period 후 호출이 방 폭파/중복 leave와 경합할 수 있으므로
        // 방이 없거나 이미 떠난 사용자라면 no-op으로 처리한다.
        Optional<Room> roomOpt = roomRepository.findById(roomId);
        if (roomOpt.isEmpty()) return List.of();
        Room room = roomOpt.get();

        if (!roomParticipantRepository.existsBy(roomId, userId)) return List.of();

        Guest guest = guestRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(UserErrorType.USER_NOT_FOUND));

        // 참가자 정보 삭제
        roomParticipantRepository.delete(roomId, userId);
        roomParticipantOrderRepository.delete(roomId, userId);

        // 참가자 수 감소
        int updatedParticipantCount = room.participantCount() - 1;
        roomRepository.updateParticipantCount(roomId, updatedParticipantCount);

        List<RoomPublishTask> tasks = new ArrayList<>();

        RoomLeaveResponse roomLeaveResponse = RoomLeaveResponse.of(guest.nickname(), updatedParticipantCount);
        RoomPublishTask roomLeaveTask = RoomPublishTask.of(DestType.BROADCAST, ROOM_LEAVE, roomId, null, roomLeaveResponse);
        tasks.add(roomLeaveTask);

        // 호스트인 경우, 방장 위임
        if (room.isHost(userId)) {

            roomParticipantOrderRepository.findFirst(roomId)
                    .ifPresentOrElse(
                            // 참석자 존재 -> 방장 위임
                            nextHostId -> {
                                roomRepository.updateHostId(roomId, nextHostId);
                                RoomPublishTask hostDelegateTask = RoomPublishTask.of(DestType.PRIVATE, HOST_DELEGATE, roomId, nextHostId, null);
                                tasks.add(hostDelegateTask);
                            },

                            // 참석자 없음 —> 방 폭파
                            () -> clearRoom(roomId)
                    );
        }

        return tasks;
    }

    /**
     * 방의 모든 Redis 상태를 정리하고 통계를 room_log에 INSERT.
     * 호출 경로: (1) 마지막 참여자 leave로 빈 방 폭파, (2) 모든 게임 종료 후 폭파(GameService.endGame).
     */
    public void clearRoom(String roomId) {
        persistRoomLog(roomId);

        roomParticipantRepository.deleteAll(roomId);
        roomParticipantOrderRepository.deleteAll(roomId);
        roomGamesRepository.delete(roomId);
        roomTotalScoreRepository.delete(roomId);
        roomMetricsRepository.delete(roomId);
        roomListRepository.delete(roomId);
        roomRepository.delete(roomId);

        // 안전망 — 모든 미니게임 namespace + room:{roomId}:* 잔재 일괄 정리.
        // race condition (finalizeMatch가 clearRoom 이후 total-scores 재기록 등)으로 잔재가 남는 케이스 방지.
        roomGameDataCleaner.cleanupAll(roomId);
    }

    /**
     * Redis 폭파 직전 누적 메트릭을 DB 로그로 옮긴다. 방 스냅샷이 사라지면 더 못 찾으므로
     * 실패해도 폭파는 계속 진행하도록 예외는 삼킨다(로그만 유실).
     */
    private void persistRoomLog(String roomId) {
        try {
            Room room = roomRepository.findById(roomId).orElse(null);
            if (room == null) return;

            RoomLog log = RoomLog.builder()
                    .roomId(roomId)
                    .title(room.title())
                    .hostId(room.hostId())
                    .createdAt(room.createdAt())
                    .destroyedAt(LocalDateTime.now())
                    .maxConcurrent(roomMetricsRepository.getMaxConcurrent(roomId))
                    .totalJoinCount(roomMetricsRepository.getJoinCount(roomId))
                    .uniqueJoinCount(roomMetricsRepository.getUniqueUserCount(roomId))
                    .build();
            roomLogRepository.save(log);
        } catch (Exception ignored) {
        }
    }

    private void validateDuplicateRoomTitle(String title) {
        String normalized = title.trim();
        if (normalized.isEmpty()) {
            return;
        }
        for (String existingRoomId : roomListRepository.findAll()) {
            Optional<Room> existing = roomRepository.findById(existingRoomId);
            if (existing.isPresent() && normalized.equals(existing.get().title().trim())) {
                throw new BusinessException(RoomErrorType.ROOM_TITLE_DUPLICATE);
            }
        }
    }

    private void validateRoomTitleLength(RoomCreateRequest request) {
        // [DEMO:...] 접두어는 시연용 메타데이터라 사용자가 보는 "실제 제목"이 아님.
        // 접두어 제외하고 남은 부분만 25자 제한 적용.
        String title = request.title();
        Matcher m = DEMO_GAMES_PATTERN.matcher(title);
        String effective = m.find() ? title.substring(m.end()).trim() : title;
        if (effective.length() > 25) {
            throw new BusinessException(RoomErrorType.ROOM_TITLE_LENGTH_LONG);
        }
    }

    private void validateGameCount(RoomCreateRequest request, List<Long> gameIds) {
        if (request.gameCount() <= 0 || request.gameCount() > 10) {
            throw new BusinessException(RoomErrorType.INVALID_GAME_COUNT);
        }
    }

    private static void validateRoomWaiting(Room room) {
        if (!room.isWaiting()) {
            throw new BusinessException(RoomErrorType.ROOM_NOT_WAITING);
        }
    }

    private void validateAlreadyJoined(String roomId, Long userId) {
        if (roomParticipantRepository.existsBy(roomId, userId)) {
            throw new BusinessException(RoomErrorType.ALREADY_JOINED_ROOM);
        }
    }

    private static void validateRoomFull(Room room) {
        if (room.isMaxParticipantCount()) {
            throw new BusinessException(RoomErrorType.ROOM_FULL);
        }
    }

    /**
     * PRIVATE 방은 비호스트가 올바른 입장 코드를 제출해야 한다. PUBLIC은 코드를 무시한다.
     */
    private void validateGuestPinIfPrivate(Room room, Long userId, String pin) {
        if (!room.isPrivateRoom()) {
            return;
        }
        if (room.isHost(userId)) {
            return;
        }
        if (pin == null || pin.isBlank()) {
            throw new BusinessException(RoomErrorType.ROOM_PIN_REQUIRED);
        }
        if (room.invitePin() == null || !invitePinsEqual(pin, room.invitePin())) {
            throw new BusinessException(RoomErrorType.ROOM_INVALID_PIN);
        }
    }

    private static boolean invitePinsEqual(String submitted, String stored) {
        if (submitted == null || stored == null) {
            return false;
        }
        String a = submitted.trim().toUpperCase(Locale.ROOT);
        String b = stored.trim().toUpperCase(Locale.ROOT);
        if (a.length() != b.length()) {
            return false;
        }
        return MessageDigest.isEqual(
                a.getBytes(StandardCharsets.UTF_8),
                b.getBytes(StandardCharsets.UTF_8)
        );
    }
}
