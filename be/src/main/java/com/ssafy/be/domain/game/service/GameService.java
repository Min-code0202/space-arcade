package com.ssafy.be.domain.game.service;

import com.ssafy.be.domain.game.dto.request.GameCreateRequest;
import com.ssafy.be.domain.game.dto.request.GameUpdateRequest;
import com.ssafy.be.domain.game.dto.response.GameCreateResponse;
import com.ssafy.be.domain.game.dto.response.GameDetailResponse;
import com.ssafy.be.domain.game.entity.Game;
import com.ssafy.be.domain.game.exception.GameErrorType;
import com.ssafy.be.domain.game.repository.GameRepository;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@RequiredArgsConstructor
@Service
public class GameService {
    private final GameRepository gameRepository;
    private final JsonConverter jsonConverter;

    @Transactional
    public GameCreateResponse createGame(GameCreateRequest request) {
        jsonConverter.validateJson(request.config(), GameErrorType.INVALID_GAME_CONFIG);
        Game game = gameRepository.save(request.toEntity());
        return GameCreateResponse.of(game.getId());
    }

    @Transactional(readOnly = true)
    public GameDetailResponse getGameDetail(Long gameId) {
        Game game = gameRepository.findById(gameId)
                .orElseThrow(() -> new BusinessException(GameErrorType.GAME_NOT_FOUND));

        return GameDetailResponse.of(game);
    }

    @Transactional
    public void updateGame(Long gameId, GameUpdateRequest request) {
        Game game = gameRepository.findById(gameId)
                .orElseThrow(() -> new BusinessException(GameErrorType.GAME_NOT_FOUND));

        jsonConverter.validateJson(request.config(), GameErrorType.INVALID_GAME_CONFIG);

        game.update(
                request.type(),
                request.title(),
                request.description(),
                request.estimatedSeconds(),
                request.config(),
                request.author()
        );
    }

    @Transactional
    public void deleteGame(Long gameId) {
        Game game = gameRepository.findById(gameId)
                .orElseThrow(() -> new BusinessException(GameErrorType.GAME_NOT_FOUND));

        gameRepository.delete(game);
    }
}
