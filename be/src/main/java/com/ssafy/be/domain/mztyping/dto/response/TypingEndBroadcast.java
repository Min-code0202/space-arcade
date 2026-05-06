package com.ssafy.be.domain.mztyping.dto.response;

import lombok.Builder;

import java.util.List;

/**
 * TYPING_END 브로드캐스트: 라운드 메타 + 리더보드.
 * 클라이언트가 제시 단어 총 글자 수를 ref 타이밍 없이 맞힌 글자 수 근사에 쓸 수 있도록 한다.
 */
@Builder
public record TypingEndBroadcast(
        int roundNumber,
        int targetCharCount,
        List<TypingEndResponse> leaderboard
) {
    public static TypingEndBroadcast of(int roundNumber, int targetCharCount, List<TypingEndResponse> leaderboard) {
        return TypingEndBroadcast.builder()
                .roundNumber(roundNumber)
                .targetCharCount(targetCharCount)
                .leaderboard(List.copyOf(leaderboard))
                .build();
    }
}
