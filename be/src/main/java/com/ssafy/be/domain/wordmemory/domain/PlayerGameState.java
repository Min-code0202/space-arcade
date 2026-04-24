package com.ssafy.be.domain.wordmemory.domain;

import java.util.List;

/**
 * 한 플레이어의 단어 외우기 게임 상태.
 *
 * [Redis 저장 형태]
 *   Key: wm:session:{sessionId}:player:{userId}
 *   Type: String (JSON 직렬화)
 *
 *   왜 Hash 말고 JSON String?
 *   - answerWords 같은 리스트 필드가 있어서 Hash 필드로 풀어넣기 애매함
 *   - 최종 제출 검증 시 "그 플레이어 상태 전체"를 한 번에 읽으면 되니 atomic read에 유리
 *
 * [record로 만든 이유]
 *   - 플레이어 상태는 생성 시점에 고정됨 (단어 목록은 변하지 않음)
 *   - 변경되는 건 별도 ZSET(랭킹)에만 저장 → 이 record는 read-only 스냅샷
 */
public record PlayerGameState(
        String userId,
        List<String> assignedWords,  // 이 플레이어에게 보여준 단어 목록 (셔플됨)
        long serverStartAt,           // 게임 시작 시각 (ms) - 검증용
        boolean isReady                // onReady 수신 여부
) {
    public PlayerGameState {
        // 컴팩트 생성자로 불변성 확보
        assignedWords = List.copyOf(assignedWords);
    }

    public PlayerGameState markReady() {
        return new PlayerGameState(userId, assignedWords, serverStartAt, true);
    }
}