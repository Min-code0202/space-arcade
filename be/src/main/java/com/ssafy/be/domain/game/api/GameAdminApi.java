package com.ssafy.be.domain.game.api;

import com.ssafy.be.domain.game.dto.request.GameCreateRequest;
import com.ssafy.be.domain.game.dto.request.GameUpdateRequest;
import com.ssafy.be.domain.game.dto.response.GameCreateResponse;
import com.ssafy.be.domain.game.dto.response.GameDetailResponse;
import com.ssafy.be.domain.game.dto.response.GameListResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;

@Tag(name = "[관리자용] Game", description = "[관리자용] 게임 API")
public interface GameAdminApi {

    @Operation(
            summary = "[관리자용] 게임 생성",
            description = "게임을 생성합니다."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "게임 생성 성공",
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = GameCreateResponse.class)
                    )
            ),
    })
    @PostMapping
    ResponseEntity<?> createGame(
            @Parameter(
                    description = "게임 생성 요청 JSON",
                    required = true,
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = GameCreateRequest.class)
                    )
            )
            @RequestBody @Valid GameCreateRequest request
    );

    @Operation(
            summary = "[관리자용] 게임 전체 조회",
            description = "등록된 게임 목록을 조회합니다."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "게임 목록 조회 성공",
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            array = @ArraySchema(schema = @Schema(implementation = GameListResponse.class))
                    )
            ),
    })
    @GetMapping
    ResponseEntity<?> getAllGames();

    @Operation(
            summary = "게임 상세 조회",
            description = "게임 상세 정보를 조회합니다."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "게임 상세 조회 성공",
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = GameDetailResponse.class)
                    )
            ),
    })
    @GetMapping("/{gameId}")
    ResponseEntity<?> getGameDetail(
            @Parameter(description = "조회할 게임 ID", required = true, example = "1")
            @PathVariable Long gameId
    );

    @Operation(
            summary = "[관리자용] 게임 수정",
            description = "게임을 수정합니다."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "게임 수정 성공"),
    })
    @PutMapping("/{gameId}")
    ResponseEntity<?> updateGame(
            @Parameter(description = "수정할 게임 ID", required = true, example = "1")
            @PathVariable Long gameId,
            @Parameter(
                    description = "게임 수정 요청 JSON",
                    required = true,
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = GameUpdateRequest.class)
                    )
            )
            @RequestBody @Valid GameUpdateRequest request
    );

    @Operation(
            summary = "[관리자용] 게임 삭제",
            description = "게임을 삭제합니다."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "게임 삭제 성공"),
    })
    @DeleteMapping("/{gameId}")
    ResponseEntity<?> deleteGame(
            @Parameter(description = "삭제할 게임 ID", required = true, example = "1")
            @PathVariable Long gameId
    );
}
