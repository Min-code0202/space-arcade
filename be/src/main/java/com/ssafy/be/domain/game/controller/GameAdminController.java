package com.ssafy.be.domain.game.controller;

import com.ssafy.be.domain.game.api.GameAdminApi;
import com.ssafy.be.domain.game.dto.request.GameCreateRequest;
import com.ssafy.be.domain.game.dto.request.GameUpdateRequest;
import com.ssafy.be.domain.game.dto.response.GameCreateResponse;
import com.ssafy.be.domain.game.dto.response.GameDetailResponse;
import com.ssafy.be.domain.game.dto.response.GameListResponse;
import com.ssafy.be.domain.game.service.GameAdminService;
import com.ssafy.be.global.response.success.SuccessResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RequiredArgsConstructor
@RequestMapping("/api/v1/games")
@RestController
public class GameAdminController implements GameAdminApi {
    private final GameAdminService gameAdminService;

    @Override
    @PostMapping
    public ResponseEntity<?> createGame(@RequestBody @Valid GameCreateRequest request) {
        GameCreateResponse response = gameAdminService.createGame(request);
        return ResponseEntity.ok(SuccessResponse.from(response));
    }

    @Override
    @GetMapping
    public ResponseEntity<?> getAllGames() {
        List<GameListResponse> response = gameAdminService.getAllGames();
        return ResponseEntity.ok(SuccessResponse.from(response));
    }

    @Override
    @GetMapping("/{gameId}")
    public ResponseEntity<?> getGameDetail(@PathVariable Long gameId) {
        GameDetailResponse response = gameAdminService.getGameDetail(gameId);
        return ResponseEntity.ok(SuccessResponse.from(response));
    }

    @Override
    @PutMapping("/{gameId}")
    public ResponseEntity<?> updateGame(@PathVariable Long gameId, @RequestBody @Valid GameUpdateRequest request) {
        gameAdminService.updateGame(gameId, request);
        return ResponseEntity.ok(SuccessResponse.ok());
    }

    @Override
    @DeleteMapping("/{gameId}")
    public ResponseEntity<?> deleteGame(@PathVariable Long gameId) {
        gameAdminService.deleteGame(gameId);
        return ResponseEntity.ok(SuccessResponse.ok());
    }
}
