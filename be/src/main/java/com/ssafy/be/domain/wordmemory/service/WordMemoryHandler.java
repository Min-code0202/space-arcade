package com.ssafy.be.domain.wordmemory.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.event.GameEndedEvent;
import com.ssafy.be.domain.game.service.GameHandler;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomParticipantRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.domain.room.repository.RoomTotalScoreRepository;
import com.ssafy.be.domain.room.scheduler.RoomScheduler;
import com.ssafy.be.domain.room.util.RankBasedScoreCalculator;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.domain.wordmemory.WordBankProvider;
import com.ssafy.be.domain.wordmemory.domain.PlayerGameState;
import com.ssafy.be.domain.wordmemory.domain.WordBank;
import com.ssafy.be.domain.wordmemory.dto.inbound.FinalSubmitMessage;
import com.ssafy.be.domain.wordmemory.dto.outbound.WordMemoryEndResponse;
import com.ssafy.be.domain.wordmemory.dto.outbound.WordMemoryStartResponse;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import com.ssafy.be.global.websocket.publisher.type.DestType;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ZSetOperations.TypedTuple;
import org.springframework.messaging.simp.SimpAttributesContextHolder;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.ThreadLocalRandom;

/**
 * 단어 외우기 라운드 라이프사이클 (GameHandler 구현).
 *
 * 흐름:
 *   init  → 이전 잔재 정리
 *   start → 단어 풀에서 sharedSet 추출, sessionSeed 저장,
 *           브로드캐스터 등록, 90초 후 강제 종료 예약
 *   onJoin   → 클라가 WORD_MEMORY_JOIN 송신 시:
 *              플레이어별 셔플 단어 생성 + ZSET/HASH 등록 + PRIVATE으로 STARTPayload 회신
 *   onProgress → 점수 업데이트만 (500ms 틱 broadcaster가 별도로 발행)
 *   onSubmit   → validator 교집합 검증 후 최종 점수 확정
 *   end   → 점수 계산 + RoomTotalScoreRepository 누적 + WORD_MEMORY_END broadcast
 *           + 세션/스케줄러 정리 + GameEndedEvent 발행
 *
 * 정상 흐름(타임아웃)과 명시 호출 모두 멱등 처리.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@SuppressWarnings("unchecked") // RoomPublishTask.of()가 raw type 반환 (framework)
public class WordMemoryHandler implements GameHandler {

    private static final int MEMORIZE_DURATION_SEC = 30;
    private static final int INPUT_DURATION_SEC = 60;
    private static final int WORD_COUNT = 30;
    private static final int TOTAL_DURATION_SEC = MEMORIZE_DURATION_SEC + INPUT_DURATION_SEC;

    /**
     * FE IntroOverlay 노출 시간(초). scheduledStartAt 도달 후 MEMORIZE 페이즈 시작 전 안내 화면.
     * 강제 종료 스케줄에 반드시 포함되어야 함 (없으면 게임이 5초 일찍 끝나는 버그).
     *
     * 참고: scheduledStartAt 자체는 GameService.MATCH_START_DELAY_SECONDS(7s)로 단일 소스 관리되어
     *       handler.start(room, scheduledStartAt) 인자로 전달된다. 자체 INTRO_DURATION_SEC 상수는 제거.
     */
    private static final int FE_INTRO_OVERLAY_SEC = 5;

    /** 게임 종료 후 자체 FinalResultBoard 노출 시간(초). 다른 게임(BULLET/HEXAGON/BLOSSOM)과 통일. */
    private static final int FINAL_RESULT_HOLD_SECONDS = 7;

    private static final Duration PLAYER_STATE_TTL = Duration.ofMinutes(10);
    private static final String PLAYER_STATE_KEY_PREFIX = "wm:session:";

    private final WordBankProvider wordBankProvider;
    private final WordMemoryScoreService scoreService;
    private final LeaderboardBroadcaster broadcaster;
    private final WordMemoryValidator validator;
    private final WordMemorySessionRegistry sessionRegistry;
    private final RoomScheduler roomScheduler;
    private final RoomPublisher roomPublisher;
    private final RoomParticipantRepository roomParticipantRepository;
    private final RoomRepository roomRepository;
    private final RoomTotalScoreRepository totalScoreRepository;
    private final GuestRepository guestRepository;
    private final StringRedisTemplate redis;
    private final ObjectMapper objectMapper;
    private final ApplicationEventPublisher eventPublisher;

    /**
     * 라운드 컨텍스트 (메모리). 멀티 인스턴스 환경에선 Redis로 옮겨야 함 — 단일 인스턴스 가정.
     * (해당 단어 정답 검증을 위한 PlayerGameState는 Redis에 별도 저장)
     */
    private final ConcurrentMap<String, SessionContext> sessions = new ConcurrentHashMap<>();

    private record SessionContext(long sessionSeed, List<String> sharedSet, long serverStartAt) {}

    @Override
    public GameType getType() {
        return GameType.WORD_MEMORY;
    }

    @Override
    public void init(Room room) {
        sessions.remove(room.roomId());
        scoreService.cleanup(room.roomId());
    }

    @Override
    public void start(Room room, long scheduledStartAt) {
        long seed = ThreadLocalRandom.current().nextLong();
        WordBank bank = wordBankProvider.getBank();
        List<String> sharedSet = bank.pickSharedSet(seed, WORD_COUNT);
        // scheduledStartAt: GameService에서 단일 소스로 전달된 MEMORIZE phase 시작 시각.
        // FE App.tsx는 이 시각까지 IntroOverlay를 노출하고, 그 후 WordMemoryGame을 마운트한다.

        sessions.put(room.roomId(), new SessionContext(seed, sharedSet, scheduledStartAt));
        broadcaster.registerSession(room.roomId());

        // 강제 종료 스케줄: scheduledStartAt 도달까지의 잔여 시간 + FE IntroOverlay(5s) + 게임(TOTAL_DURATION_SEC=90s).
        // FE IntroOverlay 시간을 빼먹으면 게임이 5초 일찍 강제 종료되는 버그가 발생한다.
        long remainingUntilStartMs = Math.max(0L, scheduledStartAt - System.currentTimeMillis());
        int forceEndDelaySec = (int) Math.ceil(remainingUntilStartMs / 1000.0)
                + FE_INTRO_OVERLAY_SEC
                + TOTAL_DURATION_SEC;
        roomScheduler.scheduleTask(room.roomId(), forceEndDelaySec, () -> end(room));

        log.info("WordMemory 시작 room={} seed={} (참가자는 JOIN 메시지로 동적 등록 — per-player shuffle anti-cheat)",
                room.roomId(), seed);
    }

    @Override
    public void end(Room room) {
        terminate(room.roomId());
    }

    // ============================================================
    //  GameEventHandler에서 호출하는 진입점
    // ============================================================

    /**
     * 클라가 WORD_MEMORY_JOIN 송신 시 호출.
     * 플레이어별 셔플 단어 생성 + 등록 + PRIVATE 회신.
     * (다른 게임은 BROADCAST + 절대시간 패턴이지만 WORD_MEMORY는 per-player shuffle anti-cheat가 의도된 동작이라 PRIVATE-on-JOIN 유지.
     *  scheduledStartAt이 동일하므로 모든 클라이언트가 같은 시각에 게임 시작 — 동기화는 동일하게 보장됨.)
     */
    public void onJoin(String roomId, Long userId) {
        bindCurrentSession(roomId, userId);

        SessionContext ctx = sessions.get(roomId);
        if (ctx == null) {
            log.debug("JOIN 무시(세션 없음) room={} user={}", roomId, userId);
            return;
        }

        String userIdStr = userId.toString();
        String nickname = guestRepository.findById(userId).map(Guest::nickname).orElse("?");

        long playerSeed = ctx.sessionSeed() ^ userIdStr.hashCode();
        WordBank bank = wordBankProvider.getBank();
        List<String> shuffled = bank.shuffleForPlayer(ctx.sharedSet(), playerSeed);

        savePlayerState(roomId, new PlayerGameState(userIdStr, shuffled, ctx.serverStartAt(), false));
        scoreService.registerPlayer(roomId, userIdStr, nickname);
        broadcaster.addParticipant(roomId, userIdStr);

        WordMemoryStartResponse payload = new WordMemoryStartResponse(
                roomId,
                Instant.now().toEpochMilli(),
                ctx.serverStartAt(),
                MEMORIZE_DURATION_SEC,
                INPUT_DURATION_SEC,
                shuffled
        );
        roomPublisher.publish(RoomPublishTask.of(
                DestType.PRIVATE,
                RoomEventType.WORD_MEMORY_START,
                roomId,
                userId,
                payload
        ));
    }

    /**
     * 진행도 보고. 클라 신뢰 — @Valid로 범위만 차단되어 들어옴.
     */
    public void onProgress(String roomId, Long userId, int score) {
        bindCurrentSession(roomId, userId);
        if (sessions.get(roomId) == null) return;
        scoreService.updateScore(roomId, userId.toString(), score);
    }

    /**
     * 최종 제출. 서버가 (할당 단어 ∩ 클라 제출) 교집합으로 진짜 점수 재계산.
     */
    public void onSubmit(String roomId, Long userId, FinalSubmitMessage submit) {
        bindCurrentSession(roomId, userId);
        if (sessions.get(roomId) == null) return;
        int finalScore = validator.validateAndScore(roomId, userId.toString(), submit);
        scoreService.updateScore(roomId, userId.toString(), finalScore);
        log.info("WordMemory 제출 room={} user={} score={}", roomId, userId, finalScore);
    }

    /**
     * WebSocket 세션 disconnect 처리.
     * broadcaster의 participants에서 제거하여 0명이면 즉시 end 트리거 → 마지막 게임 timeout 대기 회피.
     */
    public void handleDisconnect(String sessionId) {
        WordMemorySessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
        if (binding == null) return;

        if (sessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;  // 멀티 탭
        }

        String roomId = binding.roomId();
        if (sessions.get(roomId) == null) return;  // 이미 종료

        boolean nowEmpty = broadcaster.removeParticipantAndCheckEmpty(roomId, binding.userId().toString());
        if (nowEmpty) {
            // 마지막 1명까지 disconnect → 즉시 종료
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
            // STOMP context 외부 호출 — 무시
        }
    }

    // ============================================================
    //  내부
    // ============================================================

    /**
     * 라운드 종료 처리. 정상 타임아웃과 명시 호출 모두 멱등 보장.
     */
    private void terminate(String roomId) {
        SessionContext ctx = sessions.remove(roomId);
        if (ctx == null) {
            log.debug("terminate 중복 호출(이미 종료됨) room={}", roomId);
            return;
        }

        roomScheduler.cancelScheduledTask(roomId);

        // 점수 + 닉네임 조회 → 결과 조립
        Set<TypedTuple<String>> raw = scoreService.getAllRankings(roomId);
        if (raw == null) raw = Set.of();

        Set<String> uids = new HashSet<>();
        raw.forEach(t -> uids.add(t.getValue()));
        Map<String, String> nicknames = scoreService.getNicknames(roomId, uids);

        List<WordMemoryEndResponse.RankEntry> entries = computeRankings(raw, nicknames);

        // 누적 점수 저장소(공통)에 rank-inverse 통일 변환 후 기록.
        // 1224 ranking은 computeRankings에서 계산된 entries.rank()를 그대로 활용.
        // 응답 페이로드의 e.score()는 raw 정답 수(UX 표시용)이므로 그대로 두고, 여기서만 변환.
        int n = roomParticipantRepository.findAll(roomId).size();
        for (WordMemoryEndResponse.RankEntry e : entries) {
            try {
                Long userId = Long.parseLong(e.userId());
                totalScoreRepository.save(roomId, userId, RankBasedScoreCalculator.convert(e.rank(), n));
            } catch (NumberFormatException ignored) {
                // userId가 숫자가 아닌 경우 — 누적 스킵 (방어적)
            }
        }

        // 결과 broadcast
        WordMemoryEndResponse payload = new WordMemoryEndResponse(entries, System.currentTimeMillis());
        roomPublisher.publish(RoomPublishTask.of(
                DestType.BROADCAST,
                RoomEventType.WORD_MEMORY_END,
                roomId,
                null,
                payload
        ));

        // 1.5초 scheduler tick과 terminate 사이 gap에 점수 변동이 있었으면 누락 가능 → 강제 1회 broadcast.
        broadcaster.broadcastSessionOnce(roomId);

        // 정리
        broadcaster.unregisterSession(roomId);
        scoreService.cleanup(roomId);
        cleanupPlayerStates(roomId, uids);

        log.info("WordMemory 종료 room={} winner={}",
                roomId,
                entries.isEmpty() ? "없음"
                        : entries.get(0).nickname() + "(" + entries.get(0).score() + "점)");

        // 자체 FinalResultBoard가 7초간 노출된 후에 다음 게임으로 전환되도록 GameEndedEvent를 지연 발행.
        // 즉시 발행하면 GAME_INTERMEDIATE_RANK가 곧장 나가 FE의 minigame-result phase로 강제 전환되어
        // FinalResultBoard가 보이자마자 사라지는 race가 생긴다 (BULLET/HEXAGON/BLOSSOM과 동일 패턴).
        roomScheduler.scheduleTask(
                roomId,
                FINAL_RESULT_HOLD_SECONDS,
                () -> eventPublisher.publishEvent(new GameEndedEvent(roomId))
        );
    }

    /**
     * 공동 순위 계산: 점수 동일 → 같은 순위, 다음은 건너뛰기.
     */
    private List<WordMemoryEndResponse.RankEntry> computeRankings(
            Set<TypedTuple<String>> raw,
            Map<String, String> nicknames
    ) {
        if (raw.isEmpty()) return List.of();

        List<WordMemoryEndResponse.RankEntry> entries = new ArrayList<>(raw.size());
        int currentRank = 1;
        Double prevScore = null;
        int sameScoreCount = 0;

        for (TypedTuple<String> t : raw) {
            double score = t.getScore() == null ? 0 : t.getScore();
            if (prevScore != null && Double.compare(prevScore, score) == 0) {
                sameScoreCount++;
            } else {
                currentRank += sameScoreCount;
                sameScoreCount = 1;
            }
            String uid = t.getValue();
            int intScore = (int) score;
            entries.add(new WordMemoryEndResponse.RankEntry(
                    uid,
                    nicknames.getOrDefault(uid, "익명"),
                    intScore,
                    currentRank,
                    intScore + "개 단어 정답"
            ));
            prevScore = score;
        }
        return entries;
    }

    private void savePlayerState(String sessionId, PlayerGameState state) {
        try {
            String key = PLAYER_STATE_KEY_PREFIX + sessionId + ":player:" + state.userId();
            String json = objectMapper.writeValueAsString(state);
            redis.opsForValue().set(key, json, PLAYER_STATE_TTL);
        } catch (Exception e) {
            log.error("PlayerGameState 저장 실패 session={} user={}", sessionId, state.userId(), e);
        }
    }

    private PlayerGameState loadPlayerState(String sessionId, String userId) {
        try {
            String key = PLAYER_STATE_KEY_PREFIX + sessionId + ":player:" + userId;
            String json = redis.opsForValue().get(key);
            if (json == null) return null;
            return objectMapper.readValue(json, PlayerGameState.class);
        } catch (Exception e) {
            log.error("PlayerGameState 로드 실패 session={} user={}", sessionId, userId, e);
            return null;
        }
    }

    /**
     * GameHandler.handleResync 구현 — Shell의 ROOM_RESYNC 흐름에서 호출됨.
     * 활성 세션이 있으면 START 재발행하고 true. 없으면 false (Shell이 GAME_LOAD 안 보냄).
     *
     * - 기존 PlayerGameState가 있으면 그 셔플된 단어 그대로 재발행 (단어 순서 변경 없음)
     * - 없으면 (해당 match에 처음 참가) onJoin로 위임해 셔플 + 등록
     */
    @Override
    public boolean handleResync(String roomId, Long userId) {
        bindCurrentSession(roomId, userId);

        SessionContext ctx = sessions.get(roomId);
        if (ctx == null) {
            log.debug("RESYNC 무시(세션 없음) room={} user={}", roomId, userId);
            return false;
        }

        PlayerGameState existing = loadPlayerState(roomId, userId.toString());
        if (existing == null) {
            // 첫 진입과 동일하게 처리 — 셔플 + 등록 + START 재발행
            onJoin(roomId, userId);
            return true;
        }

        // 기존 상태 그대로 재발행 — 단어 순서/serverStartAt 모두 재사용
        WordMemoryStartResponse payload = new WordMemoryStartResponse(
                roomId,
                Instant.now().toEpochMilli(),
                existing.serverStartAt(),
                MEMORIZE_DURATION_SEC,
                INPUT_DURATION_SEC,
                existing.assignedWords()
        );
        roomPublisher.publish(RoomPublishTask.of(
                DestType.PRIVATE,
                RoomEventType.WORD_MEMORY_START,
                roomId,
                userId,
                payload
        ));
        log.debug("WordMemory RESYNC 처리: room={} user={}", roomId, userId);
        return true;
    }

    private void cleanupPlayerStates(String sessionId, Set<String> userIds) {
        if (userIds.isEmpty()) return;
        List<String> keys = userIds.stream()
                .map(uid -> PLAYER_STATE_KEY_PREFIX + sessionId + ":player:" + uid)
                .toList();
        redis.delete(keys);
    }
}
