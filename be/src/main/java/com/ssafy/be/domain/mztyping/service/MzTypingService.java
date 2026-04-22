package com.ssafy.be.domain.mztyping.service;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.service.GameFlow;
import com.ssafy.be.domain.mztyping.dto.response.TypingStartResponse;
import com.ssafy.be.domain.mztyping.entity.Sentence;
import com.ssafy.be.domain.mztyping.repository.SentenceRepository;
import com.ssafy.be.domain.room.scheduler.RoomScheduler;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;


import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.TYPING_END;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.TYPING_START;

@Service
@RequiredArgsConstructor
public class MzTypingService implements GameFlow {
    private static final int TOTAL_ROUNDS = 10;
    private static final int TIME_LIMIT_SECONDS = 10;
    private static final int ROUND_INTERVAL_SECONDS = 3;

    private final RoomScheduler roomScheduler;
    private final RoomPublisher roomPublisher;
    private final SentenceRepository sentenceRepository;

    @Override
    public GameType getGameType() {
        return GameType.MZ_TYPING;
    }

    @Override
    public void onGameStarted(String roomId) {
        // 랜덤으로 문장 개수 들고옴
        Sentence sentence = sentenceRepository.findRandom();

        TypingStartResponse payload = TypingStartResponse.of(1, 10, sentence);
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, TYPING_START, roomId, null, payload));

        // 시간 초과 시 자동 종료
        roomScheduler.scheduleTask(roomId, TIME_LIMIT_SECONDS, () -> onGameEnded(roomId));
    }

    @Override
    public void onGameEnded(String roomId) {
        roomPublisher.publish(
                RoomPublishTask.of(BROADCAST, TYPING_END, roomId, null, null)
        );
    }
}