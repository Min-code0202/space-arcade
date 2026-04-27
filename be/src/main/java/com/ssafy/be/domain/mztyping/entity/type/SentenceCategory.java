package com.ssafy.be.domain.mztyping.entity.type;

import lombok.RequiredArgsConstructor;

@RequiredArgsConstructor
public enum SentenceCategory {
    TREND("트렌드"),
    EMOTION("감정"),
    MEME("밈"),
    WORK("직장"),
    LOVE("연애");

    private final String description;
}
