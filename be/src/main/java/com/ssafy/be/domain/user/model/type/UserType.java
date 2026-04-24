package com.ssafy.be.domain.user.model.type;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor(access = AccessLevel.PRIVATE)
public enum UserType {
    USER("USER"), // 현재 사용 x
    GUEST("GUEST");

    private final String value;
}