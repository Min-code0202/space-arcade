package com.ssafy.be.domain.mztyping.entity;

import com.ssafy.be.domain.mztyping.entity.type.SentenceCategory;
import com.ssafy.be.domain.mztyping.entity.type.SentenceDifficulty;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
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
public class Sentence {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String content;

    private Integer timeLimit;

    @Enumerated(EnumType.STRING)
    private SentenceDifficulty difficulty;

    @Enumerated(EnumType.STRING)
    private SentenceCategory category;

    @CreatedDate
    private LocalDateTime createdAt;

    @Builder
    private Sentence(String content, Integer timeLimit, SentenceDifficulty difficulty, SentenceCategory category) {
        this.content = content;
        this.timeLimit = timeLimit;
        this.difficulty = difficulty;
        this.category = category;
    }
}
