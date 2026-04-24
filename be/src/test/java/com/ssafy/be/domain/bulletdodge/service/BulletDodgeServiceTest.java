package com.ssafy.be.domain.bulletdodge.service;

import com.ssafy.be.domain.bulletdodge.dto.response.GameStartResponse;
import com.ssafy.be.domain.bulletdodge.dto.response.ParticipantUpdateResponse;
import com.ssafy.be.domain.bulletdodge.dto.response.RoundResultResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeast;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

/**
 * 라이프사이클 통합 (Mockito).
 * SessionManager는 실제 사용, SimpMessagingTemplate만 모킹.
 */
class BulletDodgeServiceTest {

    private BulletDodgeSessionManager manager;
    private SimpMessagingTemplate template;
    private BulletDodgeService service;

    @BeforeEach
    void setUp() {
        manager = new BulletDodgeSessionManager();
        template = mock(SimpMessagingTemplate.class);
        service = new BulletDodgeService(manager, template);
    }

    private static Map<Long, String> players(String... names) {
        Map<Long, String> m = new LinkedHashMap<>();
        for (int i = 0; i < names.length; i++) m.put((long) (i + 1), names[i]);
        return m;
    }

    @Test
    @DisplayName("startGame — 세션 생성 + GameStartResponse 브로드캐스트")
    void startGame() {
        var session = service.startGame("s1", players("A", "B"));

        assertThat(session.totalCount()).isEqualTo(2);
        assertThat(manager.find("s1")).isPresent();

        ArgumentCaptor<GameStartResponse> captor = ArgumentCaptor.forClass(GameStartResponse.class);
        verify(template).convertAndSend(eq("/topic/bulletdodge/s1/start"), captor.capture());

        var payload = captor.getValue();
        assertThat(payload.gameDurationSec()).isEqualTo(60);
        assertThat(payload.phaseDurationSec()).isEqualTo(10);
        assertThat(payload.participants()).hasSize(2);
    }

    @Test
    @DisplayName("onDeath — update 브로드캐스트, 세션 상태 갱신")
    void onDeath_update() {
        service.startGame("s2", players("A", "B"));

        service.onDeath("s2", 1L, 25.0);

        // start + update 합쳐서 최소 2회 send
        verify(template, atLeast(2)).convertAndSend(any(String.class), any(Object.class));
        verify(template, atLeastOnce()).convertAndSend(
                eq("/topic/bulletdodge/s2/update"),
                any(ParticipantUpdateResponse.class)
        );

        assertThat(manager.find("s2").orElseThrow().aliveCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("전원 사망/클리어 시 자동으로 finishGame 호출 → 세션 제거 + 결과 발행")
    void 전원_종료_자동_finish() {
        service.startGame("s3", players("A", "B"));
        service.onDeath("s3", 1L, 20.0);
        service.onClear("s3", 2L);

        // 결과 발행
        verify(template).convertAndSend(
                eq("/topic/bulletdodge/s3/result"),
                any(RoundResultResponse.class)
        );

        // 세션 제거됨
        assertThat(manager.find("s3")).isEmpty();
    }

    @Test
    @DisplayName("finishGame — 점수 맵 반환 (userId → score)")
    void finishGame_반환값() {
        service.startGame("s4", players("A", "B", "C"));
        service.onDeath("s4", 1L, 50.0);
        service.onDeath("s4", 2L, 30.0);
        service.onDeath("s4", 3L, 10.0);

        // 위에서 전원 종료 → 자동 finish됨. 추가 호출 시 빈 맵.
        Map<Long, Integer> empty = service.finishGame("s4");
        assertThat(empty).isEmpty();
    }

    @Test
    @DisplayName("finishGame — alive 남은 채로 강제 종료하면 0초 사망 처리")
    void finishGame_타임아웃_강제() {
        service.startGame("s5", players("A", "B"));
        service.onDeath("s5", 1L, 35.0);
        // userId=2는 alive 그대로

        Map<Long, Integer> scores = service.finishGame("s5");

        assertThat(scores).hasSize(2);
        // A는 1등 → 2점, B는 2등(0초) → 1점
        assertThat(scores.get(1L)).isEqualTo(2);
        assertThat(scores.get(2L)).isEqualTo(1);
    }

    @Test
    @DisplayName("존재하지 않는 세션에 사망/클리어 보고 → 무시")
    void 없는_세션_무시() {
        // start 없이 곧바로 호출
        service.onDeath("nope", 1L, 10.0);
        service.onClear("nope", 2L);

        // 어떤 send도 안 일어남
        verify(template, org.mockito.Mockito.never())
                .convertAndSend(any(String.class), any(Object.class));
    }

    @Test
    @DisplayName("존재하지 않는 세션 finishGame → 빈 맵 반환")
    void finishGame_없는_세션() {
        assertThat(service.finishGame("nope")).isEmpty();
    }

    @Test
    @DisplayName("이미 종료된 참가자에게 재차 사망 보고 → 상태 변경 없음")
    void 중복_보고_방어() {
        service.startGame("s6", players("A", "B"));

        // 첫 보고는 작은 값 (clampSurvivalTime이 서버 경과시간 + 2초로 자르니 작아야 클램프 안 됨)
        service.onDeath("s6", 1L, 0.5);
        // 두 번째 보고는 더 큰 값 — 무시되어야 함 → 첫 값(0.5)이 그대로 유지되어야 함
        service.onDeath("s6", 1L, 1.5);

        var p = manager.find("s6").orElseThrow().participant(1L).orElseThrow();
        assertThat(p.survivalTimeSec()).isEqualTo(0.5);
        assertThat(p.cleared()).isFalse();
    }
}
