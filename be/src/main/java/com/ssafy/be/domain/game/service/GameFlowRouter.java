package com.ssafy.be.domain.game.service;

import com.ssafy.be.domain.game.entity.type.GameType;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Component
public class GameFlowRouter {
    private final Map<GameType, GameFlow> gameMap;

    public GameFlowRouter(List<GameFlow> flows) {
        this.gameMap = flows.stream()
                .collect(Collectors.toMap(GameFlow::getGameType, flow -> flow));
    }

    public void start(String roomId, GameType gameType) {
        gameMap.get(gameType).onGameStarted(roomId);
    }

    public void end(String roomId, GameType gameType) {
        gameMap.get(gameType).onGameEnded(roomId);
    }
}