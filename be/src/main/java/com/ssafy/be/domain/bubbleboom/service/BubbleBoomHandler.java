package com.ssafy.be.domain.bubbleboom.service;

import com.ssafy.be.domain.bubbleboom.dto.request.BubbleEndMinigameRequest;
import com.ssafy.be.domain.bubbleboom.dto.response.BubbleEndResponse;
import com.ssafy.be.domain.bubbleboom.dto.response.BubbleParticipantResponse;
import com.ssafy.be.domain.bubbleboom.dto.response.BubbleScoreUpdateResponse;
import com.ssafy.be.domain.bubbleboom.dto.response.BubbleStartResponse;
import com.ssafy.be.domain.bubbleboom.exception.BubbleBoomErrorType;
import com.ssafy.be.domain.bubbleboom.model.BubbleBoomSession;
import com.ssafy.be.domain.bubbleboom.repository.BubbleBoomScoreRepository;
import com.ssafy.be.domain.bubbleboom.repository.BubbleBoomSessionRepository;
import com.ssafy.be.domain.bubbleboom.repository.BubbleBoomSubmittedRepository;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.event.GameEndedEvent;
import com.ssafy.be.domain.game.service.GameHandler;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.model.TotalScore;
import com.ssafy.be.domain.room.repository.RoomParticipantRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.domain.room.repository.RoomTotalScoreRepository;
import com.ssafy.be.domain.room.scheduler.RoomScheduler;
import com.ssafy.be.domain.room.util.RankBasedScoreCalculator;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.exception.WebSocketException;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.messaging.simp.SimpAttributesContextHolder;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.BUBBLE_END_MINIGAME;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.BUBBLE_SCORE_UPDATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.BUBBLE_START;

@Slf4j
@Service
@RequiredArgsConstructor
public class BubbleBoomHandler implements GameHandler {
    private static final int GAME_TIME_LIMIT_SECONDS = 75;
    /**
     * scheduledStartAt 도달 후 게임 시간(75s) + 마지막 제출 grace(5s).
     * scheduledStartAt 기준이므로 handler.start 시점부터의 잔여 offset은 계산 시점에 별도 가산.
     */
    private static final int POST_SCHEDULED_START_TIMEOUT_SEC = GAME_TIME_LIMIT_SECONDS + 5;
    /** 게임 자체 최종 결과 카드(MinigameResultRanking)를 보여주는 시간. 이 후에 GAME_INTERMEDIATE_RANK로 진행. */
    private static final int FINAL_RESULT_HOLD_SECONDS = 7;
    // 1500ms 주기 — 모든 미니게임 통일 (100명 매치 부하 통일 정책).
    private static final long RANK_BROADCAST_INTERVAL_MS = 1500L;

    private final RoomScheduler roomScheduler;
    private final RoomPublisher roomPublisher;
    private final ApplicationEventPublisher eventPublisher;
    private final BubbleBoomSessionRepository sessionRepository;
    private final BubbleBoomSubmittedRepository submittedRepository;
    private final BubbleBoomScoreRepository scoreRepository;
    private final BubbleBoomSessionRegistry sessionRegistry;
    private final RoomParticipantRepository roomParticipantRepository;
    private final RoomRepository roomRepository;
    private final RoomTotalScoreRepository roomTotalScoreRepository;
    private final GuestRepository guestRepository;

    private final ScheduledExecutorService broadcastExecutor = Executors.newScheduledThreadPool(1);
    private final ConcurrentHashMap<String, ScheduledFuture<?>> rankingTasks = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, List<RankSnapshotEntry>> lastBroadcastSnapshots = new ConcurrentHashMap<>();

    private record RankSnapshotEntry(Long userId, double score, int rank) {
    }

    @PreDestroy
    public void shutdown() {
        broadcastExecutor.shutdownNow();
    }

    @Override
    public GameType getType() {
        return GameType.BUBBLE_BOOM;
    }

    @Override
    public void init(Room room) {
        String roomId = room.roomId();

        // 이전 잔존 데이터 정리 (재시작/이상 종료 대비)
        sessionRepository.delete(roomId);
        submittedRepository.delete(roomId);
        scoreRepository.delete(roomId);
    }

    @Override
    public void start(Room room, long scheduledStartAt) {
        String roomId = room.roomId();
        LocalDateTime now = LocalDateTime.now();

        // 세션 메타정보 저장.
        // room.participantCount()는 호스트 중복 카운트 버그 → 실제 등록된 참가자 수로 직접 계산.
        // 솔로 플레이 시 1명 제출 즉시 종료 판정(1 >= 1 true)되도록 보장 (BulletDodge와 동일 패턴).
        int actualParticipantCount = roomParticipantRepository.findAll(roomId).size();
        BubbleBoomSession session = BubbleBoomSession.of(
                actualParticipantCount,
                GAME_TIME_LIMIT_SECONDS,
                now,
                scheduledStartAt
        );
        sessionRepository.save(roomId, session);

        // 게임 시작 브로드캐스트 (표준 START 페이로드).
        // scheduledStartAt: GameService에서 단일 소스로 전달된 게임 시작 시각.
        long nowEpochMs = now.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        BubbleStartResponse response = BubbleStartResponse.of(
                roomId,
                nowEpochMs,
                scheduledStartAt,
                GAME_TIME_LIMIT_SECONDS,
                actualParticipantCount
        );
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, BUBBLE_START, roomId, null, response));

        // 300ms 주기 랭킹 배치 태스크 시작
        ensureRankingTask(roomId);

        // 타임아웃 안전망: 모든 클라가 *_END_MINIGAME 보내면 즉시 종료, 아니면 fallback.
        // scheduledStartAt 도달까지의 잔여 시간 + 게임 시간 + 마지막 제출 grace.
        long remainingUntilStartMs = Math.max(0L, scheduledStartAt - nowEpochMs);
        int safetyTimeoutSec = (int) Math.ceil(remainingUntilStartMs / 1000.0)
                + POST_SCHEDULED_START_TIMEOUT_SEC;
        roomScheduler.scheduleTask(roomId, safetyTimeoutSec, () -> end(room));
    }

    @Override
    public void end(Room room) {
        String roomId = room.roomId();

        // 멱등성: 이미 종료되어 세션이 없으면 무시
        if (sessionRepository.findById(roomId).isEmpty()) {
            return;
        }

        // 점수 변동 없는 솔로/빠른 종료 케이스에서 publishRankingUpdate의 skip-equals 가드 때문에
        // FE가 BUBBLE_SCORE_UPDATE를 한 번도 못 받는 버그 방어.
        // 랭킹 태스크 중지 전에 dedup snapshot 비우고 마지막 1회 강제 broadcast.
        lastBroadcastSnapshots.remove(roomId);
        publishRankingUpdate(roomId);

        // 랭킹 배치 태스크 중지
        cancelRankingTask(roomId);
        lastBroadcastSnapshots.remove(roomId);

        // 자체 게임 점수를 누적 점수(RoomTotalScoreRepository)에 rank-inverse 통일 패턴으로 변환 후 누적.
        // 미제출자도 자체 zset에 점수가 있으면 포함되어 데이터 손실 없음.
        // 1224 ranking + N - rank + 1 변환은 RankBasedScoreCalculator가 담당.
        List<TotalScore> gameScores = scoreRepository.findAllRanked(roomId);
        int n = roomParticipantRepository.findAll(roomId).size();
        RankBasedScoreCalculator.compute(gameScores, TotalScore::score, n)
                .forEach(r -> roomTotalScoreRepository.save(roomId, r.entry().userId(), r.rankBasedScore()));

        // Redis 정리
        sessionRepository.delete(roomId);
        submittedRepository.delete(roomId);
        scoreRepository.delete(roomId);

        // 게임 자체 최종 결과 카드를 7초 보여준 뒤 누적 점수 화면(GAME_INTERMEDIATE_RANK)으로 진행.
        // 즉시 GameEndedEvent를 발행하면 FE의 MinigameResultRanking 오버레이가 보일 새도 없이
        // GamePage가 between-games로 전환되어 사라짐 (CarrotRaid/MirrorTyping과 동일 패턴 적용).
        roomScheduler.scheduleTask(
                roomId,
                FINAL_RESULT_HOLD_SECONDS,
                () -> eventPublisher.publishEvent(new GameEndedEvent(roomId))
        );
    }

    public void applyScoreDelta(String roomId, Long userId, int delta) {
        // 게임 진행 중인지 검증
        sessionRepository.findById(roomId)
                .orElseThrow(() -> new WebSocketException(BubbleBoomErrorType.SESSION_NOT_FOUND));

        // sessionId binding — disconnect 시 해당 사용자 식별을 위해 메시지마다 멱등 등록
        bindCurrentSession(roomId, userId);

        // 자체 게임 점수만 증가 (브로드캐스트는 300ms 배치 태스크가 처리)
        scoreRepository.save(roomId, userId, delta);
    }

    public void applyEnd(Room room, Long userId, BubbleEndMinigameRequest request) {
        String roomId = room.roomId();

        // 게임 진행 중인지 검증
        BubbleBoomSession session = sessionRepository.findById(roomId)
                .orElseThrow(() -> new WebSocketException(BubbleBoomErrorType.SESSION_NOT_FOUND));

        // sessionId binding — disconnect 처리 안전망
        bindCurrentSession(roomId, userId);

        // 중복 제출 검증
        if (submittedRepository.existsBy(roomId, userId)) {
            throw new WebSocketException(BubbleBoomErrorType.ALREADY_SUBMITTED);
        }
        submittedRepository.save(roomId, userId);

        // 개인 결과 PRIVATE 회신
        BubbleEndResponse response = BubbleEndResponse.of(
                request.finalScore(), request.maxCombo(), request.cleared()
        );
        roomPublisher.publish(RoomPublishTask.of(PRIVATE, BUBBLE_END_MINIGAME, roomId, userId, response));

        // 모든 인원 제출 완료 시 즉시 종료 (타임아웃 대기 X)
        if (submittedRepository.count(roomId) >= session.participantCount()) {
            roomScheduler.cancelScheduledTask(roomId);
            end(room);
        }
    }

    /**
     * GameHandler.handleResync 구현 — Shell의 ROOM_RESYNC 흐름에서 호출됨.
     * 활성 세션이 있으면 PRIVATE BUBBLE_START 재발행.
     * scheduledStartAt은 session에 저장된 원본 값을 그대로 사용 — 이전엔 startedAt + DELAY로
     * 재계산했지만 MATCH_START_DELAY_SECONDS 상수가 변경되면 원본과 어긋나는 문제 있음.
     *
     * Redis backward compat: 모델 변경 전에 저장된 세션은 scheduledStartAtMs=0 → 그 경우만
     * startedAt + DELAY로 fallback (배포 직후 5분 동안만 영향, TTL 만료되면 새 세션은 정상).
     */
    @Override
    public boolean handleResync(String roomId, Long userId) {
        BubbleBoomSession session = sessionRepository.findById(roomId).orElse(null);
        if (session == null) return false;

        long scheduledStartAtMs = session.scheduledStartAtMs();
        if (scheduledStartAtMs == 0L) {
            long startedAtMs = session.startedAt()
                    .atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli();
            scheduledStartAtMs = startedAtMs
                    + com.ssafy.be.domain.game.service.GameService.MATCH_START_DELAY_SECONDS * 1000L;
        }

        BubbleStartResponse response = BubbleStartResponse.of(
                roomId,
                System.currentTimeMillis(),
                scheduledStartAtMs,
                GAME_TIME_LIMIT_SECONDS,
                session.participantCount()
        );
        roomPublisher.publish(RoomPublishTask.of(PRIVATE, BUBBLE_START, roomId, userId, response));
        return true;
    }

    /**
     * WebSocket 세션 disconnect 처리. CARROT/PLUM/MIRROR 패턴.
     * disconnect한 사용자를 "제출 완료"로 카운트하여 GAME_END 누락 방어.
     */
    public void handleDisconnect(String sessionId) {
        BubbleBoomSessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
        if (binding == null) return;

        if (sessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;  // 멀티 탭: 다른 active 세션 남아있음
        }

        String roomId = binding.roomId();
        Long userId = binding.userId();

        BubbleBoomSession session = sessionRepository.findById(roomId).orElse(null);
        if (session == null) return;

        if (submittedRepository.existsBy(roomId, userId)) return;
        submittedRepository.save(roomId, userId);

        if (submittedRepository.count(roomId) >= session.participantCount()) {
            roomScheduler.cancelScheduledTask(roomId);
            Room room = roomRepository.findById(roomId)
                    .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));
            end(room);
        }
    }

    private void bindCurrentSession(String roomId, Long userId) {
        try {
            String sessionId = SimpAttributesContextHolder.currentAttributes().getSessionId();
            sessionRegistry.bind(sessionId, roomId, userId);
        } catch (IllegalStateException ignored) {
            // STOMP context 외부에서 호출된 경우 — 무시
        }
    }

    private void ensureRankingTask(String roomId) {
        rankingTasks.computeIfAbsent(roomId, ignored -> broadcastExecutor.scheduleAtFixedRate(
                () -> {
                    try {
                        publishRankingUpdate(roomId);
                    } catch (Exception exception) {
                        log.error("Failed to publish bubble boom ranking. roomId={}", roomId, exception);
                    }
                },
                RANK_BROADCAST_INTERVAL_MS,
                RANK_BROADCAST_INTERVAL_MS,
                TimeUnit.MILLISECONDS
        ));
    }

    private void cancelRankingTask(String roomId) {
        ScheduledFuture<?> future = rankingTasks.remove(roomId);
        if (future != null) {
            future.cancel(false);
        }
    }

    private void publishRankingUpdate(String roomId) {
        List<TotalScore> ranked = scoreRepository.findAllRanked(roomId);
        if (ranked.isEmpty()) return;

        // 이전 broadcast와 동일한 (userId, score, rank) 조합이면 skip — 불필요한 네트워크/렌더 부하 방지
        List<RankSnapshotEntry> currentSnapshot = new ArrayList<>(ranked.size());
        for (int i = 0; i < ranked.size(); i++) {
            TotalScore entry = ranked.get(i);
            currentSnapshot.add(new RankSnapshotEntry(entry.userId(), entry.score(), i + 1));
        }
        List<RankSnapshotEntry> previous = lastBroadcastSnapshots.get(roomId);
        if (previous != null && previous.equals(currentSnapshot)) return;
        lastBroadcastSnapshots.put(roomId, currentSnapshot);

        List<BubbleParticipantResponse> participants = new ArrayList<>(ranked.size());
        for (int i = 0; i < ranked.size(); i++) {
            TotalScore entry = ranked.get(i);
            String nickname = guestRepository.findById(entry.userId())
                    .map(Guest::nickname)
                    .orElse(null);
            participants.add(BubbleParticipantResponse.of(
                    entry.userId(), nickname, (long) entry.score(), i + 1
            ));
        }

        BubbleScoreUpdateResponse response = BubbleScoreUpdateResponse.of(
                participants, LocalDateTime.now()
        );
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, BUBBLE_SCORE_UPDATE, roomId, null, response));
    }
}
