package com.ssafy.be.domain.mztyping.entity.type;

import lombok.RequiredArgsConstructor;

@RequiredArgsConstructor
public enum SentenceDifficulty {
    EASY("쉬움"),
    NORMAL("보통"),
    HARD("어려움");

    private final String description;
}
