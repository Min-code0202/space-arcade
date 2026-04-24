package com.ssafy.be.domain.wordmemory;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.ssafy.be.domain.wordmemory.config.WordMemoryConfig;
import com.ssafy.be.domain.wordmemory.domain.WordBank;
import com.ssafy.be.domain.wordmemory.dto.outbound.GameResult;
import com.ssafy.be.domain.wordmemory.dto.outbound.StartPayload;
import com.ssafy.be.domain.wordmemory.service.LeaderboardBroadcaster;
import com.ssafy.be.domain.wordmemory.service.WordMemoryScoreService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.DefaultTypedTuple;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.data.redis.core.ZSetOperations.TypedTuple;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * WordMemorySession 통합 시나리오 테스트.
 *
 * Redis/STOMP 외부 시스템은 Mockito로 모킹.
 * 검증 포인트: 참가자별 push, ZSET 초기화, 브로드캐스터 등록, 종료 정리.
 */
class WordMemorySessionTest {

    private WordBankProvider wordBankProvider;
    private WordMemoryScoreService scoreService;
    private LeaderboardBroadcaster broadcaster;
    private SimpMessagingTemplate messagingTemplate;
    private StringRedisTemplate redis;
    private ValueOperations<String, String> valueOps;
    private ObjectMapper objectMapper;

    private WordMemorySession session;

    @BeforeEach
    void setUp() {
        wordBankProvider = mock(WordBankProvider.class);
        scoreService = mock(WordMemoryScoreService.class);
        broadcaster = mock(LeaderboardBroadcaster.class);
        messagingTemplate = mock(SimpMessagingTemplate.class);
        redis = mock(StringRedisTemplate.class);
        @SuppressWarnings("unchecked")
        ValueOperations<String, String> v = mock(ValueOperations.class);
        valueOps = v;
        objectMapper = new ObjectMapper();

        when(redis.opsForValue()).thenReturn(valueOps);

        // WordBank: 30개 단어 풀
        List<String> pool = IntStream.range(0, 30).mapToObj(i -> "word" + i).toList();
        WordBank bank = new WordBank(pool);
        when(wordBankProvider.getBank()).thenReturn(bank);

        session = new WordMemorySession(
                wordBankProvider, scoreService, broadcaster,
                messagingTemplate, redis, objectMapper
        );
    }

    @Test
    @DisplayName("startGame은 모든 참가자에게 개인 채널로 StartPayload를 push한다")
    void startGame_각_참가자에게_push() {
        Map<String, String> participants = orderedMap(
                "u1", "철수",
                "u2", "영희",
                "u3", "민수"
        );

        session.startGame("s1", new WordMemoryConfig(30, 60, 30), participants);

        // 3명 각각에게 1번씩 push
        verify(messagingTemplate, times(3)).convertAndSendToUser(
                anyString(), eq("/queue/game/word-memory/start"), any(StartPayload.class)
        );
        verify(messagingTemplate).convertAndSendToUser(
                eq("u1"), eq("/queue/game/word-memory/start"), any(StartPayload.class)
        );
        verify(messagingTemplate).convertAndSendToUser(
                eq("u3"), eq("/queue/game/word-memory/start"), any(StartPayload.class)
        );
    }

    @Test
    @DisplayName("startGame은 점수 ZSET 초기화와 브로드캐스터 등록을 호출한다")
    void startGame_랭킹_초기화_및_등록() {
        Map<String, String> participants = orderedMap("u1", "철수", "u2", "영희");

        session.startGame("s2", new WordMemoryConfig(30, 60, 30), participants);

        verify(scoreService).initSession("s2", participants);
        verify(broadcaster).registerSession(eq("s2"), eq(participants.keySet()));
    }

    @Test
    @DisplayName("startGame은 PlayerGameState를 Redis에 저장한다 (참가자 수만큼)")
    void startGame_플레이어_상태_저장() {
        Map<String, String> participants = orderedMap("u1", "A", "u2", "B");

        session.startGame("s3", new WordMemoryConfig(30, 60, 30), participants);

        // 2명 → ValueOps.set 2번 호출
        verify(valueOps, times(2)).set(anyString(), anyString(), any());
    }

    @Test
    @DisplayName("한 명에게 push가 실패해도 다른 참가자 처리는 계속된다 (부분 실패 격리)")
    void startGame_부분_실패_격리() {
        // u2에게 push 시도 시 RuntimeException
        org.mockito.Mockito.doThrow(new RuntimeException("network down"))
                .when(messagingTemplate).convertAndSendToUser(
                        eq("u2"), anyString(), any()
                );

        Map<String, String> participants = orderedMap("u1", "A", "u2", "B", "u3", "C");

        // 예외 전파되지 않고 정상 반환
        session.startGame("s4", new WordMemoryConfig(30, 60, 30), participants);

        // 다른 참가자는 정상 push
        verify(messagingTemplate).convertAndSendToUser(eq("u1"), anyString(), any());
        verify(messagingTemplate).convertAndSendToUser(eq("u3"), anyString(), any());
        // 그래도 랭킹/브로드캐스터는 등록됨
        verify(scoreService).initSession(eq("s4"), any());
        verify(broadcaster).registerSession(eq("s4"), any());
    }

    @Test
    @DisplayName("finishGame은 결과를 방 토픽으로 브로드캐스트하고 정리 작업을 수행한다")
    void finishGame_브로드캐스트_및_정리() {
        // 참가자 3명, 점수 (12, 9, 9)
        Set<TypedTuple<String>> rankings = new LinkedHashSet<>();
        rankings.add(new DefaultTypedTuple<>("u1", 12.0));
        rankings.add(new DefaultTypedTuple<>("u2", 9.0));
        rankings.add(new DefaultTypedTuple<>("u3", 9.0));
        when(scoreService.getAllRankings("s5")).thenReturn(rankings);
        when(scoreService.getNicknames(eq("s5"), any())).thenReturn(
                Map.of("u1", "철수", "u2", "영희", "u3", "민수")
        );

        GameResult result = session.finishGame("s5");

        // 토픽으로 결과 발행
        verify(messagingTemplate).convertAndSend(
                eq("/topic/game/word-memory/s5/result"), any(GameResult.class)
        );

        // 정리 호출
        verify(broadcaster).unregisterSession("s5");
        verify(scoreService).cleanup("s5");
        verify(redis).delete(org.mockito.ArgumentMatchers.<Collection<String>>any());

        // 결과 내용 검증: 공동 순위 (1, 2, 2)
        assertThat(result.rankings()).hasSize(3);
        assertThat(result.rankings().get(0).rank()).isEqualTo(1);
        assertThat(result.rankings().get(0).score()).isEqualTo(12);
        assertThat(result.rankings().get(1).rank()).isEqualTo(2);
        assertThat(result.rankings().get(2).rank()).isEqualTo(2);
        assertThat(result.rankings().get(0).detail()).contains("12");
    }

    @Test
    @DisplayName("finishGame: 빈 세션이면 빈 결과 + 브로드캐스터만 해제")
    void finishGame_빈_세션() {
        when(scoreService.getAllRankings("s6")).thenReturn(Set.of());

        GameResult result = session.finishGame("s6");

        assertThat(result.rankings()).isEmpty();
        verify(broadcaster).unregisterSession("s6");
        // 빈 세션이면 토픽 발행도 cleanup도 안 함 (방어적)
        verify(messagingTemplate, never()).convertAndSend(anyString(), any(GameResult.class));
        verify(scoreService, never()).cleanup(anyString());
    }

    /**
     * Java의 Map.of()는 순서가 보장되지 않아 push 순서 검증이 흔들릴 수 있어
     * 테스트에선 LinkedHashMap으로 순서 고정.
     */
    private static Map<String, String> orderedMap(String... kv) {
        Map<String, String> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) {
            m.put(kv[i], kv[i + 1]);
        }
        return m;
    }
}
