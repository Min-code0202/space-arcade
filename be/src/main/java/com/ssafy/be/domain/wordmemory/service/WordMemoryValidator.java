package com.ssafy.be.domain.wordmemory.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ssafy.be.domain.wordmemory.domain.PlayerGameState;
import com.ssafy.be.domain.wordmemory.dto.inbound.FinalSubmitMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * 최종 제출 검증.
 *
 * [검증 원칙]
 *   클라는 "맞혔다고 주장하는 단어 목록"을 제출하고,
 *   서버는 실제 그 플레이어에게 할당된 단어와 교집합을 낸다.
 *
 *   → 클라가 허위로 100개 주장해도 서버가 원본과 대조하므로 의미 없음
 *
 * [정규화]
 *   FE와 동일한 규칙으로 정규화해야 함 (Single Source of Truth 위반 주의)
 *   - trim()
 *   - toLowerCase(Locale.ROOT) - Locale 지정 안 하면 터키어 i 문제 등 발생
 *
 * [상한선 방어]
 *   입력 단계 60초 동안 물리적으로 가능한 입력 수를 상한으로 잡음.
 *   초당 10개는 말 안 되는 속도 → 60초 × 10 = 600이 한계.
 *   wordCount 최대치(60)보다 크게 잡아도 ∩ 연산이 상한임.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class WordMemoryValidator {

    private final StringRedisTemplate redis;
    private final ObjectMapper objectMapper;

    private String stateKey(String sessionId, String userId) {
        return "wm:session:" + sessionId + ":player:" + userId;
    }

    /**
     * 최종 점수 계산. (할당된 단어 ∩ 클라가 맞혔다고 주장한 단어) 의 크기.
     *
     * @return 진짜 점수 (교집합 크기)
     */
    public int validateAndScore(String sessionId, String userId, FinalSubmitMessage submit) {
        PlayerGameState state = loadPlayerState(sessionId, userId);
        if (state == null) {
            log.warn("플레이어 상태 없음. 부정 제출 가능성. session={} user={}", sessionId, userId);
            return 0;
        }

        // 서버가 이 플레이어에게 할당한 단어를 정규화된 Set으로
        Set<String> assigned = new HashSet<>(state.assignedWords().size());
        for (String w : state.assignedWords()) {
            assigned.add(normalize(w));
        }

        // 클라 제출 단어를 정규화하며 교집합 카운트
        //   같은 단어 여러 번 제출해도 Set이라 자동 중복 제거
        Set<String> claimed = new HashSet<>();
        for (String raw : submit.correctWords()) {
            String n = normalize(raw);
            if (n.isEmpty()) continue;
            claimed.add(n);
        }

        // 교집합 크기 = 진짜 점수
        int score = 0;
        for (String c : claimed) {
            if (assigned.contains(c)) score++;
        }

        // 로깅: 클라 주장과 실제 점수 차이가 크면 의심
        int claimedSize = claimed.size();
        if (claimedSize > score && claimedSize - score > 5) {
            log.warn("제출 불일치 session={} user={} claimed={} actual={}",
                    sessionId, userId, claimedSize, score);
        }

        return score;
    }

    private PlayerGameState loadPlayerState(String sessionId, String userId) {
        String json = redis.opsForValue().get(stateKey(sessionId, userId));
        if (json == null) return null;

        try {
            return objectMapper.readValue(json, PlayerGameState.class);
        } catch (JsonProcessingException e) {
            log.error("PlayerGameState 역직렬화 실패 session={} user={}", sessionId, userId, e);
            return null;
        }
    }

    /**
     * FE의 normalizeWord와 동일 규칙. 둘이 어긋나면 정답도 오답 처리됨.
     *
     * @see <code>fe/games/word-memory/src/utils/normalize.ts</code>
     */
    public static String normalize(String raw) {
        return raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
    }
}