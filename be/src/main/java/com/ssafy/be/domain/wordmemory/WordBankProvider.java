package com.ssafy.be.domain.wordmemory;

import com.ssafy.be.domain.wordmemory.domain.WordBank;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * 단어 풀 공급자.
 *
 * [왜 별도 클래스?]
 *   단어 풀 출처가 바뀔 가능성이 있음 (파일 → DB → 외부 API)
 *   변경 포인트를 이 클래스 하나로 격리.
 *
 * [현재 구현]
 *   classpath:words/korean.txt 에서 1단어/1줄 형식 로드
 *   앱 시작 시 한 번만 읽고 메모리 유지 (불변 리스트)
 *
 * [다른 언어/테마 추가 시]
 *   Map<String, WordBank>로 여러 뱅크 관리 가능하게 확장
 */
@Slf4j
@Component
public class WordBankProvider {

    private static final String WORD_FILE = "words/korean.txt";

    private WordBank wordBank;

    @PostConstruct
    void loadWords() {
        List<String> words = new ArrayList<>();
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(
                        new ClassPathResource(WORD_FILE).getInputStream(),
                        StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                String trimmed = line.trim();
                if (!trimmed.isEmpty() && !trimmed.startsWith("#")) {
                    words.add(trimmed);
                }
            }
        } catch (Exception e) {
            log.error("단어 풀 로드 실패: {}. 기본 단어 사용.", WORD_FILE, e);
            words = getDefaultWords();
        }

        if (words.size() < 60) {
            log.warn("단어 풀이 너무 작음: {}개. 최소 60개 권장.", words.size());
        }

        this.wordBank = new WordBank(words);
        log.info("WordBank 로드 완료: {} ({}개 단어)", WORD_FILE, words.size());
    }

    public WordBank getBank() {
        return wordBank;
    }

    private List<String> getDefaultWords() {
        // 파일 로드 실패 시 최소 동작 보장용 (한글 60개)
        return List.of(
                "사과", "바나나", "포도", "딸기", "수박",
                "하늘", "바람", "구름", "태양", "달",
                "강아지", "고양이", "토끼", "거북이", "햄스터",
                "학교", "도서관", "병원", "시장", "공원",
                "연필", "지우개", "가방", "책상", "의자",
                "봄", "여름", "가을", "겨울", "무지개",
                "사자", "호랑이", "코끼리", "기린", "원숭이",
                "자동차", "버스", "지하철", "기차", "비행기",
                "밥", "국", "김치", "라면", "빵",
                "머리", "얼굴", "코", "입", "귀",
                "산", "강", "바다", "호수", "숲",
                "시계", "거울", "우산", "모자", "신발"
        );
    }
}