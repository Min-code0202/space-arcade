package com.ssafy.be.domain.room.controller;

import com.ssafy.be.domain.room.api.RoomApi;
import com.ssafy.be.domain.room.dto.request.RoomCreateRequest;
import com.ssafy.be.domain.room.dto.response.RoomCreateResponse;
import com.ssafy.be.domain.room.dto.response.RoomListResponse;
import com.ssafy.be.domain.room.service.RoomService;
import com.ssafy.be.global.auth.security.userdetails.CustomUserDetails;
import com.ssafy.be.global.response.success.SuccessResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;


@RequiredArgsConstructor
@RequestMapping("/api/v1/rooms")
@RestController
public class RoomController implements RoomApi {
    private final RoomService roomService;

    @Override
    @PostMapping
    public ResponseEntity<?> createRoom(@RequestBody @Valid RoomCreateRequest request,
                                        @AuthenticationPrincipal CustomUserDetails userDetails) {
        RoomCreateResponse response = roomService.createRoom(request, userDetails.getUserId());
        return ResponseEntity.ok(SuccessResponse.from(response));
    }

    @Override
    @GetMapping
    public ResponseEntity<?> getAllRooms() {
        List<RoomListResponse> response = roomService.getAllRooms();
        return ResponseEntity.ok(SuccessResponse.from(response));
    }

    @PostMapping("/{roomId}")
    public ResponseEntity<?> joinRoom(@PathVariable String roomId,
                                      @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        roomService.joinRoom(roomId, userDetails.getUserId());
        return ResponseEntity.ok(SuccessResponse.ok());
    }
}


