package com.ssafy.be.domain.game.service;

import com.ssafy.be.domain.game.dto.response.GameLoadResponse;
import com.ssafy.be.domain.game.entity.Game;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.event.GameEndedEvent;
import com.ssafy.be.domain.game.exception.GameErrorType;
import com.ssafy.be.domain.game.repository.GameRepository;
import com.ssafy.be.domain.room.dto.response.RoomTotalScoreResponse;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.model.TotalScore;
import com.ssafy.be.domain.room.model.type.RoomStatus;
import com.ssafy.be.domain.room.repository.RoomGamesRepository;
import com.ssafy.be.domain.room.repository.RoomListRepository;
import com.ssafy.be.domain.room.repository.RoomParticipantOrderRepository;
import com.ssafy.be.domain.room.repository.RoomParticipantRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.domain.room.repository.RoomMetricsRepository;
import com.ssafy.be.domain.room.repository.RoomTotalScoreRepository;
import com.ssafy.be.domain.room.scheduler.RoomScheduler;
import com.ssafy.be.domain.room.util.RankBasedScoreCalculator;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.*;
import static java.util.stream.Collectors.*;

@Slf4j
@RequiredArgsConstructor
@Service
public class GameService {
    public static final int GAME_START_DELAY_SECONDS = 3;
    public static final int LOAD_GAME_DELAY_SECONDS = 5;
    /**
     * scheduledStartAt offset(초). handler.start 호출 시점부터 미니게임 playable phase가 시작되는 시각까지의 간격.
     * 모든 게임 통일 — FE는 이 시각을 deadline으로 사용해 슬롯/포탈 컷오프 + 카운트다운 풀 표시를 동기화한다.
     * 즉 GAME_LOAD broadcast 시점 + GAME_START_DELAY_SECONDS(3s) + MATCH_START_DELAY_SECONDS(10s) = +13s가 scheduledStartAt.
     *
     * 7s → 10s: 느린 회선 사용자 자산 다운로드 buffer. mp4→gif 전환 + SlotReveal hold +2.5s에 더해 최종 안전망.
     * 모든 클라이언트가 mount + 자산 prefetch 마치고 sync 잡을 시간 — 플레이어 수와 무관하게 고정.
     */
    public static final int MATCH_START_DELAY_SECONDS = 10;
    private final RoomRepository roomRepository;
    private final RoomListRepository roomListRepository;
    private final RoomGamesRepository roomGamesRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final RoomParticipantOrderRepository roomParticipantOrderRepository;
    private final RoomTotalScoreRepository roomTotalScoreRepository;
    private final RoomMetricsRepository roomMetricsRepository;
    private final GameRepository gameRepository;
    private final GuestRepository guestRepository;
    private final GameExecutor gameExecutor;
    private final RoomScheduler roomScheduler;
    private final RoomPublisher roomPublisher;
    private final GameHandlerRegistry handlerRegistry;

    /**
     * ROOM_RESYNC 받았을 때 — 사용자가 새로고침/재접속한 경우 현재 진행 중인 게임 상태를
     * PRIVATE으로 재발행한다. 방이 PLAYING 상태가 아니면 no-op.
     *
     * 흐름:
     *   1) 현재 인덱스의 게임 정보로 GAME_LOAD를 PRIVATE 재발행 (scheduledStartAt = past
     *      → FE GamePage가 슬롯/포탈 애니메이션 스킵하고 바로 playing 진입)
     *   2) 해당 게임 핸들러의 handleResync 호출 → 게임별 START 페이로드 PRIVATE 재발행
     */
    @SuppressWarnings("unchecked") // RoomPublishTask.of()가 raw type 반환 (framework)
    public void resyncCurrentGame(String roomId, Long userId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));

        // PLAYING 상태가 아니면 게임이 안 돌고 있음 — ROOM_SYNC만으로 충분 (RoomSyncHandler가 별도로 다룸)
        if (room.status() != RoomStatus.PLAYING) {
            return;
        }

        int currentIndex = room.currentGameIndex();
        if (currentIndex < 0) return; // 아직 첫 게임도 시작 안 함

        Long gameId = roomGamesRepository.findByIndex(roomId, currentIndex)
                .orElse(null);
        if (gameId == null) return;
        Game game = gameRepository.findById(gameId).orElse(null);
        if (game == null) return;

        // 진행된 + 현재 게임 히스토리 (FE 진행 바 표시용)
        List<Long> allGameIds = roomGamesRepository.findAll(roomId);
        List<Long> historyIds = allGameIds.subList(0, currentIndex + 1);
        Map<Long, GameType> gameTypeById = gameRepository.findAllById(historyIds).stream()
                .collect(toMap(Game::getId, Game::getType));
        List<GameType> gameHistories = historyIds.stream()
                .map(gameTypeById::get)
                .toList();

        // 게임별 START 페이로드 PRIVATE 재발행 시도 — 핸들러가 자체 세션 상태로 구성.
        // 활성 세션이 없으면(직전 게임 끝났고 다음 게임 schedule 대기 중) handleResync가 false 반환.
        boolean resynced;
        try {
            GameHandler handler = handlerRegistry.get(game.getType());
            resynced = handler.handleResync(roomId, userId);
        } catch (Exception e) {
            resynced = false;
        }

        // 활성 세션이 있어 START 재발행을 한 경우에만 GAME_LOAD를 PRIVATE으로 보낸다.
        // (false면 FE는 다음 GAME_LOAD broadcast를 그대로 기다림 — between-games 케이스)
        if (!resynced) return;

        // scheduledStartAt을 과거 시각으로 보내 FE가 "이미 시작됨"으로 처리하도록.
        // (FE GamePage가 scheduledStartAt < now면 슬롯/포탈 스킵하고 바로 playing 진입)
        long pastScheduledAt = System.currentTimeMillis() - 1000L;

        GameLoadResponse response = GameLoadResponse.of(
                game, currentIndex, room.gameCount(), gameHistories, pastScheduledAt
        );
        roomPublisher.publish(RoomPublishTask.of(
                com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE,
                GAME_LOAD, roomId, userId, response
        ));
    }

    public void startGame(String roomId, Long userId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));

        // 호스트 유저 검증
        validateHostUser(userId, room);

        // 방 대기중 상태 검증
        validateWaitingState(room);

        // 방 상태 게임중으로 변경
        roomRepository.updateStatus(roomId, RoomStatus.PLAYING);
        roomRepository.updateStartedAt(roomId, LocalDateTime.now());

        roomPublisher.publish(RoomPublishTask.of(BROADCAST, GAME_START, roomId, userId, null));

        // 게임 불러옴
        loadNextGame(room);
    }

    private void loadNextGame(Room room) {
        String roomId = room.roomId();
        int nextGameIndex = room.currentGameIndex() + 1;

        // 다음 진행할 게임 있는지 검증
        validateNextGameExists(room, nextGameIndex);

        // 진행할 게임 불러옴
        Long gameId = roomGamesRepository.findByIndex(roomId, nextGameIndex)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_GAME_INDEX_NOT_FOUND));

        Game game = gameRepository.findById(gameId)
                .orElseThrow(() -> new BusinessException(GameErrorType.GAME_NOT_FOUND));

        // 방 현재 진행중인 게임 변경
        roomRepository.updateCurrentGameIndex(roomId, nextGameIndex);

        // 현재까지 진행된 게임 타입 목록 조회 (Redis 저장 순서 유지)
        List<Long> allGameIds = roomGamesRepository.findAll(roomId);
        List<Long> historyIds = allGameIds.subList(0, nextGameIndex + 1);

        Map<Long, GameType> gameTypeById = gameRepository.findAllById(historyIds).stream()
                .collect(toMap(Game::getId, Game::getType));

        List<GameType> gameHistories = historyIds.stream()
                .map(gameTypeById::get)
                .toList();

        // 단일 소스 원칙: scheduledStartAt을 GameService에서 1회 계산해서 GAME_LOAD payload와
        // gameExecutor → handler.start 양쪽에 동일한 값을 전달.
        // 각 handler는 자체 offset 상수를 가지지 않고 받은 값을 그대로 사용한다.
        long scheduledStartAt = System.currentTimeMillis()
                + (GAME_START_DELAY_SECONDS + MATCH_START_DELAY_SECONDS) * 1000L;

        // 불러온 게임 정보 broadcast
        GameLoadResponse response = GameLoadResponse.of(
                game, nextGameIndex, room.gameCount(), gameHistories, scheduledStartAt
        );
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, GAME_LOAD, roomId, null, response));

        // 게임 진행 예약 — gameExecutor에 동일 scheduledStartAt 전달
        roomScheduler.scheduleTask(
                roomId,
                GAME_START_DELAY_SECONDS,
                () -> gameExecutor.execute(room, game, scheduledStartAt)
        );
    }

    @EventListener
    public void onGameEnded(GameEndedEvent event) {
        Room room = roomRepository.findById(event.roomId())
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));

        // 튕김 추적: 게임 종료 trigger 시 어떤 thread/caller에서 왔는지 + room 상태 같이 로깅.
        // GameEndedEvent는 각 게임 핸들러의 terminate에서 발행 → caller stack은 그 시점이 아니라
        // Spring async event listener context. 호출 thread 이름과 room.currentGameIndex로 추정 가능.
        log.info("onGameEnded received room={} currentGameIndex={} hasNext={} thread={}",
                event.roomId(), room.currentGameIndex(), room.hasNextGame(),
                Thread.currentThread().getName());

        // 중간 결과 집계
        aggregateInterimResult(room);

        // 다음 게임이 존재할 경우, 진행
        if (room.hasNextGame()) {
            roomScheduler.scheduleTask(event.roomId(), LOAD_GAME_DELAY_SECONDS, () -> loadNextGame(room));
            return;
        }

        // 게임 종료
        log.info("endGame trigger room={} — 최종 게임 종료", event.roomId());
        endGame(room);
    }

    private void aggregateInterimResult(Room room) {
        List<TotalScore> result = roomTotalScoreRepository.findAllRanked(room.roomId());
        List<RoomTotalScoreResponse> response = toRankedResponse(result);
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, GAME_INTERMEDIATE_RANK, room.roomId(), null, response));
    }

    /**
     * 누적 점수 순위 표시용 변환 — 1224 competition ranking 적용 (동점자 같은 rank, 다음은 동점자 수만큼 skip).
     * 이전엔 단순 i+1로 매겨 동점자도 1,2,3,4가 됐던 버그 수정.
     * (RankBasedScoreCalculator의 rankBasedScore는 N-rank+1 변환점수라 여기서 사용 X — raw score 표시.)
     */
    private List<RoomTotalScoreResponse> toRankedResponse(List<TotalScore> sorted) {
        return RankBasedScoreCalculator.compute(sorted, TotalScore::score, sorted.size())
                .stream()
                .map(r -> {
                    TotalScore ts = r.entry();
                    String nickname = guestRepository.findById(ts.userId())
                            .map(Guest::nickname)
                            .orElse(null);
                    return RoomTotalScoreResponse.of(nickname, r.rank(), ts.score());
                })
                .toList();
    }

    private void endGame(Room room) {
        roomRepository.updateStatus(room.roomId(), RoomStatus.FINISHED);

        // TODO: 최종 결과 broadcast
        List<TotalScore> result = roomTotalScoreRepository.findAllRanked(room.roomId());
        List<RoomTotalScoreResponse> response = toRankedResponse(result);

        roomPublisher.publish(RoomPublishTask.of(BROADCAST, GAME_END, room.roomId(), null, response));

        // 방 관련 레디스 데이터 정리
        clearRoom(room);
    }

    public GameType getCurrentGame(String roomId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));

        Long gameId = roomGamesRepository.findByIndex(roomId, room.currentGameIndex())
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_GAME_INDEX_NOT_FOUND));

        Game game = gameRepository.findById(gameId)
                .orElseThrow(() -> new BusinessException(GameErrorType.GAME_NOT_FOUND));

        return game.getType();
    }

    private void clearRoom(Room room) {
        roomListRepository.delete(room.roomId());
        roomGamesRepository.delete(room.roomId());
        roomParticipantRepository.deleteAll(room.roomId());
        roomParticipantOrderRepository.deleteAll(room.roomId());
        roomTotalScoreRepository.delete(room.roomId());
        roomMetricsRepository.delete(room.roomId());
        roomRepository.delete(room.roomId());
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

    private static void validateNextGameExists(Room room, int nextGameIndex) {
        if (room.isGameIndexEnded(nextGameIndex)) {
            throw new BusinessException(RoomErrorType.ROOM_GAME_INDEX_ENDED);
        }
    }
}
