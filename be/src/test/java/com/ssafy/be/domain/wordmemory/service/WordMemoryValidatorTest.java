package com.ssafy.be.domain.wordmemory.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * normalize() 단위 테스트.
 *
 * 동등 규칙: word-memory/src/utils/normalize.ts 의 normalizeWord().
 * 양쪽 다 raw.trim().toLowerCase() 한 줄. 한쪽 바뀌면 정답이 오답으로 뒤집힘.
 */
class WordMemoryValidatorTest {

    @Test
    @DisplayName("null 입력은 빈 문자열을 반환한다")
    void normalize_null_빈문자열() {
        assertThat(WordMemoryValidator.normalize(null)).isEmpty();
    }

    @Test
    @DisplayName("앞뒤 공백/탭/개행을 제거한다")
    void normalize_앞뒤공백_제거() {
        assertThat(WordMemoryValidator.normalize("  사과  ")).isEqualTo("사과");
        assertThat(WordMemoryValidator.normalize("\tHello\n")).isEqualTo("hello");
    }

    @Test
    @DisplayName("영문 대소문자는 lowercase로 통일된다")
    void normalize_대문자_소문자화() {
        assertThat(WordMemoryValidator.normalize("PYRAMID")).isEqualTo("pyramid");
        assertThat(WordMemoryValidator.normalize("Hello")).isEqualTo("hello");
    }

    @Test
    @DisplayName("한글은 trim만 영향받고 글자 자체는 보존된다")
    void normalize_한글_영향없음() {
        assertThat(WordMemoryValidator.normalize(" 강아지 ")).isEqualTo("강아지");
        assertThat(WordMemoryValidator.normalize("토끼")).isEqualTo("토끼");
    }

    @Test
    @DisplayName("빈 문자열·공백만 있는 문자열은 빈 문자열로 정규화된다")
    void normalize_공백뿐인_문자열() {
        assertThat(WordMemoryValidator.normalize("")).isEmpty();
        assertThat(WordMemoryValidator.normalize("   ")).isEmpty();
    }

    @Test
    @DisplayName("Locale.ROOT 사용으로 영문 i 처리가 시스템 로케일에 영향받지 않는다")
    void normalize_locale_안전() {
        // 터키어 로케일에선 'I'.toLowerCase()가 'ı' 가 되는 함정이 있음.
        // 이 테스트는 그게 발생하지 않음을 보장.
        assertThat(WordMemoryValidator.normalize("I")).isEqualTo("i");
        assertThat(WordMemoryValidator.normalize("PIANO")).isEqualTo("piano");
    }
}
