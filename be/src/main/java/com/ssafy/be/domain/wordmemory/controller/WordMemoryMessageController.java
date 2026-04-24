package com.ssafy.be.domain.wordmemory.controller;

import com.ssafy.be.domain.wordmemory.dto.inbound.FinalSubmitMessage;
import com.ssafy.be.domain.wordmemory.dto.inbound.ProgressMessage;
import com.ssafy.be.domain.wordmemory.service.WordMemoryScoreService;
import com.ssafy.be.domain.wordmemory.service.WordMemoryValidator;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.stereotype.Controller;

import java.security.Principal;

/**
 * 단어 외우기 게임의 WebSocket 메시지 컨트롤러.
 *
 * [엔드포인트 설계]
 *   /app/game/word-memory/{sessionId}/progress → 진행도 (200ms throttled)
 *   /app/game/word-memory/{sessionId}/submit   → 최종 제출 (1회)
 *
 * [인증]
 *   Principal은 STOMP CONNECT 시 JWT에서 추출된 userId.
 *   이 부분은 공통 프레임워크(다른 팀원 담당)에서 셋업됨.
 *
 * [예외 처리]
 *   STOMP 메시지 컨트롤러의 예외는 ErrorHandler + @MessageExceptionHandler로.
 *   여기서는 비즈니스 에러를 /user/queue/errors로 돌려보내는 형태로 조립 권장.
 */
@Slf4j
@Controller
@RequiredArgsConstructor
public class WordMemoryMessageController {

    private final WordMemoryScoreService scoreService;
    private final WordMemoryValidator validator;
    // TODO: GameSessionManager는 공통 프레임워크 확정 후 주입
    //       여기서는 세션 종료 시 호출할 콜백 인터페이스로 추상화하는 게 좋음

    /**
     * 진행도 수신.
     *
     * [신뢰 정책]
     *   검증 X. 랭킹 연출용이라 살짝 틀려도 무해.
     *   단, @Valid로 명백한 이상값(음수, 상한 초과)은 기본 차단.
     *
     * [throttle]
     *   FE에서 200ms throttle 적용되어 옴. 서버에서는 추가 rate limit 불필요하지만,
     *   악의적 클라 대비가 필요하면 @RateLimited 커스텀 어노테이션 고려.
     */
    @MessageMapping("/game/word-memory/{sessionId}/progress")
    public void onProgress(
            @DestinationVariable String sessionId,
            @Valid @Payload ProgressMessage msg,
            Principal principal,
            SimpMessageHeaderAccessor headerAccessor
    ) {
        if (principal == null) {
            log.warn("인증되지 않은 진행도 메시지 session={}", sessionId);
            return;
        }
        String userId = principal.getName();
        scoreService.updateScore(sessionId, userId, msg.score());
        // 별도 push 없음. LeaderboardBroadcaster가 500ms 틱으로 발행.
    }

    /**
     * 최종 제출 수신.
     *
     * [책임]
     *   - 제출 검증 (서버 보유 단어와 교집합)
     *   - 최종 점수 확정 (ZSET 덮어쓰기)
     *   - 세션 매니저에 "이 유저 완료" 통지
     *
     * [타이밍]
     *   - 90초 경과 전에도 클라가 조기 제출 가능 (단어 다 맞힌 경우)
     *   - 90초 경과 후 서버가 타임아웃으로 강제 수집
     *   - 어느 경우든 1회만 처리 (중복 제출 무시)
     */
    @MessageMapping("/game/word-memory/{sessionId}/submit")
    public void onSubmit(
            @DestinationVariable String sessionId,
            @Valid @Payload FinalSubmitMessage msg,
            Principal principal
    ) {
        if (principal == null) {
            log.warn("인증되지 않은 제출 메시지 session={}", sessionId);
            return;
        }
        String userId = principal.getName();

        int finalScore = validator.validateAndScore(sessionId, userId, msg);
        scoreService.updateScore(sessionId, userId, finalScore);

        log.info("최종 제출 session={} user={} score={}", sessionId, userId, finalScore);

        // TODO: GameSessionManager.markSubmitted(sessionId, userId)
        //       전원 제출되면 GameResult 브로드캐스트 + 세션 정리
    }
}