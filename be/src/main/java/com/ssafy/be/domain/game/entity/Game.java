package com.ssafy.be.domain.game.entity;

import com.ssafy.be.domain.game.entity.type.GameType;
import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.LocalDateTime;

@EntityListeners(AuditingEntityListener.class)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
public class Game {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    private GameType type;

    private String title;

    private String description;

    private Integer estimatedSeconds;

    private String config;

    private String author;

    @CreatedDate
    private LocalDateTime createdAt;

    @Builder
    private Game(GameType type, String title, String description, Integer estimatedSeconds, String config, String author) {
        this.type = type;
        this.title = title;
        this.description = description;
        this.estimatedSeconds = estimatedSeconds;
        this.config = config;
        this.author = author;
    }

    public void update(GameType type, String title, String description, Integer estimatedSeconds, String config, String author) {
        this.type = type;
        this.title = title;
        this.description = description;
        this.estimatedSeconds = estimatedSeconds;
        this.config = config;
        this.author = author;
    }
}
