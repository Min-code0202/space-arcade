package com.ssafy.be.domain.room.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "room_log")
public class RoomLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 64)
    private String roomId;

    private String title;

    private Long hostId;

    private LocalDateTime createdAt;

    private LocalDateTime destroyedAt;

    private int maxConcurrent;

    private long totalJoinCount;

    private long uniqueJoinCount;

    @Builder
    private RoomLog(String roomId, String title, Long hostId,
                    LocalDateTime createdAt, LocalDateTime destroyedAt,
                    int maxConcurrent, long totalJoinCount, long uniqueJoinCount) {
        this.roomId = roomId;
        this.title = title;
        this.hostId = hostId;
        this.createdAt = createdAt;
        this.destroyedAt = destroyedAt;
        this.maxConcurrent = maxConcurrent;
        this.totalJoinCount = totalJoinCount;
        this.uniqueJoinCount = uniqueJoinCount;
    }
}
