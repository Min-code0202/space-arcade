package com.ssafy.be.domain.wordmemory.dto.inbound;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * 최종 제출 메시지 (클라 → 서버).
 *
 * STOMP 목적지: /app/game/word-memory/{sessionId}/submit
 *
 * [핵 방지 핵심 지점]
 *   진행도는 신뢰하지만 최종 점수는 서버가 검증한다.
 *   - 클라가 "맞혔다고 주장하는 단어 목록 전체"를 여기서 제출
 *   - 서버: (assignedWords ∩ correctWords) 교집합 크기 = 진짜 점수
 *   - 즉 클라가 "abc, xyz 100개 맞췄음!" 해도 서버가 실제 할당된 단어와 대조
 *
 * [빈 리스트 허용]
 *   - 한 단어도 못 맞춘 플레이어의 0점 제출은 정상 플레이 → @NotEmpty 금지
 *   - null만 막으면 됨 (Jackson이 [] 비어있을 때도 빈 리스트로 역직렬화)
 *
 * [size 제한]
 *   - 단어 개수는 wordCount 상한 (최대 60)이지만 여유 있게 100으로
 *   - 각 단어 길이도 제한하지 않으면 메모리 폭탄 가능
 */
public record FinalSubmitMessage(
        @NotNull
        @Size(max = 100, message = "제출 가능한 단어는 최대 100개입니다")
        List<@Size(max = 50, message = "단어는 50자 이내") String> correctWords
) {}