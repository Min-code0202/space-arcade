package com.ssafy.be.domain.room.api;

import com.ssafy.be.domain.room.dto.request.RoomCreateRequest;
import com.ssafy.be.domain.room.dto.request.RoomJoinRequest;
import com.ssafy.be.domain.room.dto.response.RoomCreateResponse;
import com.ssafy.be.domain.room.dto.response.RoomListResponse;
import com.ssafy.be.global.auth.security.userdetails.CustomUserDetails;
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
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

@Tag(name = "Room", description = "방 API")
public interface RoomApi {

    @Operation(
            summary = "방 생성",
            description = "호스트가 방을 생성합니다."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "방 생성 성공",
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = RoomCreateResponse.class)
                    )
            ),
    })
    @PostMapping
    ResponseEntity<?> createRoom(
            @Parameter(
                    description = "방 생성 요청 JSON",
                    required = true,
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = RoomCreateRequest.class)
                    )
            )
            @RequestBody @Valid RoomCreateRequest request,
            @Parameter(hidden = true) @AuthenticationPrincipal CustomUserDetails userDetails
    );

    @Operation(
            summary = "방 전체 조회",
            description = "전체 방 목록을 조회합니다."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "방 목록 조회 성공",
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            array = @ArraySchema(schema = @Schema(implementation = RoomListResponse.class))
                    )
            ),
    })
    @GetMapping
    ResponseEntity<?> getAllRooms();

    @Operation(
            summary = "방 입장",
            description = "유저가 특정 방에 입장합니다."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "방 입장 성공"),
    })
    @PostMapping("/{roomId}")
    ResponseEntity<?> joinRoom(
            @Parameter(description = "방 ID", required = true, example = "550e8400-e29b-41d4-a716-446655440000")
            @PathVariable String roomId,
            @Parameter(
                    description = "입장 요청 JSON (비공개·비호스트는 pin(입장 코드) 필수)",
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = RoomJoinRequest.class)
                    )
            )
            @RequestBody(required = false) RoomJoinRequest request,
            @Parameter(hidden = true) @AuthenticationPrincipal CustomUserDetails userDetails
    );
}
