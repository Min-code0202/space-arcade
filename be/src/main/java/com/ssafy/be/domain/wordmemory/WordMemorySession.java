package com.ssafy.be.domain.wordmemory;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.ssafy.be.domain.wordmemory.config.WordMemoryConfig;
import com.ssafy.be.domain.wordmemory.domain.PlayerGameState;
import com.ssafy.be.domain.wordmemory.domain.WordBank;
import com.ssafy.be.domain.wordmemory.dto.outbound.GameResult;
import com.ssafy.be.domain.wordmemory.dto.outbound.GameResult.PlayerResult;
import com.ssafy.be.domain.wordmemory.dto.outbound.StartPayload;
import com.ssafy.be.domain.wordmemory.service.LeaderboardBroadcaster;
import com.ssafy.be.domain.wordmemory.service.WordMemoryScoreService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.*;

/**
 * 단어 외우기 게임 세션 매니저.
 *
 * [역할]
 *   게임 공통 프레임워크(다른 팀원 담당)가 방(Room)에서 "단어 외우기 게임 시작해줘" 할 때
 *   이 클래스의 startGame()이 호출됨.
 *
 *   이후 생명주기:
 *     startGame()  → 단어 분배 + 개인 페이로드 push + 브로드캐스터 등록
 *     (진행)       → 컨트롤러가 진행도/제출 수신
 *     finishGame() → 타임아웃 or 전원 제출 시 최종 결과 브로드캐스트
 *
 * [공통 프레임워크와의 결합도]
 *   현재는 이 클래스가 독립적으로 동작하도록 설계됨.
 *   나중에 공통 GameSession 추상 클래스가 확정되면 이 클래스가 그걸 implement하는
 *   형태로 변경되면 됨. 지금은 메서드 시그니처만 "공통이 될 법한" 형태로 유지.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class WordMemorySession {

    private static final Duration PLAYER_STATE_TTL = Duration.ofMinutes(10);

    private final WordBankProvider wordBankProvider;  // 단어 풀 공급자 (DB or 파일)
    private final WordMemoryScoreService scoreService;
    private final LeaderboardBroadcaster broadcaster;
    private final SimpMessagingTemplate messagingTemplate;
    private final StringRedisTemplate redis;
    private final ObjectMapper objectMapper;

    /**
     * 게임 시작.
     *
     * @param sessionId    세션 ID (방 + 라운드로 만들어진 고유값)
     * @param config       meta.json의 config 역직렬화 결과
     * @param participants userId → nickname 맵
     */
    public void startGame(
            String sessionId,
            WordMemoryConfig config,
            Map<String, String> participants
    ) {
        long seed = System.nanoTime();  // 추후 서버시각 기반으로 교체 가능
        WordBank bank = wordBankProvider.getBank();

        // 방 전체 공유 단어 세트
        List<String> sharedSet = bank.pickSharedSet(seed, config.wordCount());

        long serverStartAt = System.currentTimeMillis();

        // 플레이어별 셔플 + 상태 저장 + 페이로드 push
        //   한 명 실패해도 다른 참가자 게임은 정상 진행시켜야 함 (부분 실패 격리).
        int failed = 0;
        for (var entry : participants.entrySet()) {
            String userId = entry.getKey();
            try {
                long playerSeed = seed ^ userId.hashCode();
                List<String> shuffled = bank.shuffleForPlayer(sharedSet, playerSeed);

                savePlayerState(sessionId, new PlayerGameState(
                        userId, shuffled, serverStartAt, false
                ));

                StartPayload payload = new StartPayload(
                        serverStartAt,
                        config.memorizeDurationSec(),
                        config.inputDurationSec(),
                        shuffled
                );
                messagingTemplate.convertAndSendToUser(
                        userId, "/queue/game/word-memory/start", payload
                );
            } catch (Exception e) {
                failed++;
                log.error("플레이어 게임 시작 처리 실패 session={} user={}", sessionId, userId, e);
            }
        }

        // 랭킹 초기화 + 브로드캐스터 등록
        scoreService.initSession(sessionId, participants);
        broadcaster.registerSession(sessionId, participants.keySet());

        log.info("단어 외우기 세션 시작 session={} players={} failed={}",
                sessionId, participants.size(), failed);
    }

    /**
     * 게임 종료 & 결과 브로드캐스트.
     *
     * [호출 시점]
     *   - 전원 제출 완료 (공통 프레임워크가 감지)
     *   - 타임아웃 (공통 프레임워크의 스케줄러)
     */
    public GameResult finishGame(String sessionId) {
        Set<ZSetOperations.TypedTuple<String>> raw = scoreService.getAllRankings(sessionId);
        if (raw == null || raw.isEmpty()) {
            broadcaster.unregisterSession(sessionId);
            return new GameResult(List.of(), System.currentTimeMillis());
        }

        // 닉네임 일괄 조회
        Set<String> uids = new HashSet<>();
        raw.forEach(t -> uids.add(t.getValue()));
        Map<String, String> nicknames = scoreService.getNicknames(sessionId, uids);

        // 공동순위 계산하며 결과 조립
        List<PlayerResult> rankings = new ArrayList<>(raw.size());
        int currentRank = 1;
        Double prevScore = null;
        int sameScoreCount = 0;

        for (ZSetOperations.TypedTuple<String> t : raw) {
            double score = t.getScore() == null ? 0 : t.getScore();
            if (prevScore != null && Double.compare(prevScore, score) == 0) {
                sameScoreCount++;
            } else {
                currentRank += sameScoreCount;
                sameScoreCount = 1;
            }
            String uid = t.getValue();
            rankings.add(new PlayerResult(
                    uid,
                    nicknames.getOrDefault(uid, "익명"),
                    (int) score,
                    currentRank,
                    (int) score + "개 단어 정답"
            ));
            prevScore = score;
        }

        GameResult result = new GameResult(rankings, System.currentTimeMillis());

        // 방 전체에 결과 브로드캐스트
        messagingTemplate.convertAndSend(
                "/topic/game/word-memory/" + sessionId + "/result", result
        );

        // 리소스 정리
        broadcaster.unregisterSession(sessionId);
        scoreService.cleanup(sessionId);
        cleanupPlayerStates(sessionId, uids);

        log.info("단어 외우기 세션 종료 session={} winners={}",
                sessionId,
                rankings.isEmpty() ? "없음" : rankings.get(0).nickname() + "(" + rankings.get(0).score() + ")");

        return result;
    }

    // ------------------------------------------------------------
    // 내부 유틸
    // ------------------------------------------------------------
    private void savePlayerState(String sessionId, PlayerGameState state) {
        try {
            String key = "wm:session:" + sessionId + ":player:" + state.userId();
            String json = objectMapper.writeValueAsString(state);
            redis.opsForValue().set(key, json, PLAYER_STATE_TTL);
        } catch (Exception e) {
            log.error("PlayerGameState 저장 실패 session={} user={}", sessionId, state.userId(), e);
            throw new IllegalStateException("게임 상태 저장 실패", e);
        }
    }

    private void cleanupPlayerStates(String sessionId, Set<String> userIds) {
        List<String> keys = userIds.stream()
                .map(uid -> "wm:session:" + sessionId + ":player:" + uid)
                .toList();
        redis.delete(keys);
    }
}