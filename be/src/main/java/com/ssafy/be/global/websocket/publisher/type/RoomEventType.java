package com.ssafy.be.global.websocket.publisher.type;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public enum RoomEventType {
    // COMMON
    ROOM_SYNC("방 정보 동기화"),
    ROOM_JOIN("방 참가"),
    ROOM_LEAVE("방 나가기"),
    ROOM_RESYNC("방/게임 재동기화 (새로고침/재접속 시 클라가 요청)"),
    HOST_DELEGATE("방장 위임"),

    GAME_START("방 전체 게임 시작"),
    GAME_LOAD("게임 불러오기"),
    GAME_INTERMEDIATE_RANK("게임 중간 랭킹 전달"),
    GAME_END("게임 종료"),

    // MZ TYPING
    TYPING_START("타이핑 시작"),
    /** playEndsAt 도달 — 클라이언트 즉시 SUBMIT 유도(TYPING_END보다 항상 먼저 나감) */
    TYPING_ROUND_CLOSE("MZ 타이핑 라운드 입력 종료"),
    TYPING_END("타이핑 종료"),
    /** 라운드 사이 방 Redis 누적 랭킹 — GAME_INTERMEDIATE_RANK와 동일 페이로드, 셸은 무시 */
    TYPING_ROOM_CUMULATIVE("MZ 타자 방 누적(라운드 간)"),
    TYPING_SUBMIT("타이핑 제출"),
    TYPING_RESULT("타이핑 결과"),

    // CARROT RAID
    CARROT_READY("당근 레이드 준비"),
    CARROT_SCORE_UPDATE("당근 레이드 점수 갱신"),
    CARROT_END_MINIGAME("당근 레이드 종료"),
    CARROT_START("당근 레이드 시작"),
    CARROT_RANKING_UPDATE("당근 레이드 랭킹 갱신"),
    CARROT_FINAL_RANKING("당근 레이드 최종 랭킹"),

    // BLOSSOM
    BLOSSOM_JOIN("매화일섬 입장"),
    BLOSSOM_SCORE_UPDATE("매화일섬 점수 갱신"),
    BLOSSOM_END_MINIGAME("매화일섬 종료"),
    BLOSSOM_START("매화일섬 시작 (BROADCAST)"),

    // BUBBLE BOOM
    BUBBLE_START("풍선터뜨리기 시작"),
    BUBBLE_SCORE_UPDATE("풍선터뜨리기 점수 갱신"),
    BUBBLE_END_MINIGAME("풍선터뜨리기 종료"),

    // MIRROR TYPING
    MIRROR_START("거울타자 시작"),
    MIRROR_SCORE_UPDATE("거울타자 점수 갱신"),
    MIRROR_END_MINIGAME("거울타자 종료"),
    
    BLOSSOM_RANKING_UPDATE("매화일섬 랭킹 갱신"),
    BLOSSOM_FINAL_RANKING("매화일섬 최종 랭킹"),

    // DASH DASH
    DASH_DASH_READY("대쉬대쉬 준비"),
    DASH_DASH_SCORE_UPDATE("대쉬대쉬 점수 갱신"),
    DASH_DASH_END_MINIGAME("대쉬대쉬 종료"),

    // IN THE HEXAGON
    IN_THE_HEXAGON_READY("인더헥사곤 준비"),
    IN_THE_HEXAGON_SCORE_UPDATE("인더헥사곤 점수 갱신"),
    IN_THE_HEXAGON_END_MINIGAME("인더헥사곤 종료"),

    // 서버 → 클라이언트 게임별 이벤트 (게임 시작 broadcast / 라이브 랭킹 갱신)
    DASH_DASH_START("대쉬대쉬 시작"),
    DASH_DASH_RANKING_UPDATE("대쉬대쉬 라이브 랭킹"),
    IN_THE_HEXAGON_START("인더헥사곤 시작"),
    IN_THE_HEXAGON_RANKING_UPDATE("인더헥사곤 라이브 랭킹"),
    // BULLET DODGE
    BULLET_DODGE_READY("총알 피하기 준비 (클라→서버: PRIVATE START 요청)"),
    BULLET_DODGE_START("총알 피하기 시작 (seed 분배)"),
    BULLET_DODGE_DEATH("총알 피하기 사망 보고"),
    BULLET_DODGE_CLEAR("총알 피하기 60초 클리어 보고"),
    BULLET_DODGE_UPDATE("총알 피하기 참가자 사망/클리어 알림"),
    BULLET_DODGE_END("총알 피하기 라운드 종료"),

    // WORD MEMORY
    WORD_MEMORY_JOIN("단어 외우기 입장 (클라→서버: 셔플 단어 요청)"),
    WORD_MEMORY_START("단어 외우기 개인별 셔플 단어 회신"),
    WORD_MEMORY_PROGRESS("단어 외우기 진행도 (200ms throttle)"),
    WORD_MEMORY_SUBMIT("단어 외우기 최종 제출"),
    WORD_MEMORY_LEADERBOARD("단어 외우기 개인화 랭킹 (500ms 틱)"),
    WORD_MEMORY_END("단어 외우기 라운드 종료"),

    // SPELL CASTING (마법 영창 — 시퀀스 입력 게임)
    SPELL_CASTING_JOIN("마법 영창 입장 (클라→서버: 시드 요청)"),
    SPELL_CASTING_START("마법 영창 시작 (공통 시드 회신)"),
    SPELL_CASTING_PROGRESS("마법 영창 진행도 (점수 throttle)"),
    SPELL_CASTING_LEADERBOARD("마법 영창 개인화 랭킹 (500ms 틱)"),
    SPELL_CASTING_END("마법 영창 라운드 종료"),

    // DRAWING (그려라, AI — 5라운드 그림 인식 게임. 점수는 클라 TF.js 추론 결과 0~100을 BE가 그대로 저장)
    DRAWING_START("그려라AI 라운드 시작 (BROADCAST: scheduledStartAt + target 키워드)"),
    DRAWING_ROUND_CLOSE("그려라AI 라운드 입력 종료 (BROADCAST: 클라 즉시 SUBMIT 유도)"),
    DRAWING_SUBMIT("그려라AI 점수 제출 (클라→서버, PRIVATE 응답)"),
    DRAWING_ROUND_RANK("그려라AI 라운드별 랭킹 (BROADCAST)"),
    DRAWING_END("그려라AI 게임 종료 누적 랭킹 (BROADCAST)"),

    // PLAGUE APOTHECARY (역병 약제사 — 약병 합 = TARGET dram, 시드 기반 페이즈별 TARGET)
    PLAGUE_APOTHECARY_JOIN("역병 약제사 입장"),
    PLAGUE_APOTHECARY_SCORE_UPDATE("역병 약제사 점수 갱신"),
    PLAGUE_APOTHECARY_END_MINIGAME("역병 약제사 종료"),
    PLAGUE_APOTHECARY_START("역병 약제사 시작 (BROADCAST + 시드)"),
    PLAGUE_APOTHECARY_RANKING_UPDATE("역병 약제사 라이브 랭킹"),
    PLAGUE_APOTHECARY_FINAL_RANKING("역병 약제사 최종 랭킹 (PRIVATE)"),

    // FROG HOP (개굴개굴 점핑)
    // READY: FE 호환용 — BE는 더 이상 READY wait 패턴 안 씀(즉시 START broadcast).
    // FE 구버전이 송신해도 enum/handler 매핑 실패 → 에러 토스트 방지 위해 no-op로 흡수.
    FROG_HOP_READY("개굴개굴 점핑 준비 (FE 호환 no-op)"),
    FROG_HOP_START("개굴개굴 점핑 시작"),
    FROG_HOP_SCORE_UPDATE("개굴개굴 점핑 점수 갱신"),
    FROG_HOP_END_MINIGAME("개굴개굴 점핑 종료"),
    FROG_HOP_RANKING_UPDATE("개굴개굴 점핑 라이브 랭킹"),
    FROG_HOP_FINAL_RANKING("개굴개굴 점핑 최종 랭킹 (PRIVATE)"),

    // RA FALL (라 떨구기 — 이집트 벽화 톤, 활쏘기로 태양 표적 명중. 시드 기반 spawn 시퀀스)
    RA_FALL_JOIN("라 떨구기 입장"),
    RA_FALL_SCORE_UPDATE("라 떨구기 점수 갱신"),
    RA_FALL_END_MINIGAME("라 떨구기 종료"),
    RA_FALL_START("라 떨구기 시작 (BROADCAST + 시드)"),
    RA_FALL_RANKING_UPDATE("라 떨구기 라이브 랭킹"),
    RA_FALL_FINAL_RANKING("라 떨구기 최종 랭킹 (PRIVATE)"),

    // ELEMENT CLASH (원소팡 — 6원소 매치-3 보드)
    ELEMENT_READY("원소팡 준비"),
    ELEMENT_SCORE_UPDATE("원소팡 점수 갱신"),
    ELEMENT_END_MINIGAME("원소팡 종료"),
    ELEMENT_START("원소팡 시작 (BROADCAST + 시드)"),
    ELEMENT_RANKING_UPDATE("원소팡 라이브 랭킹"),
    ELEMENT_FINAL_RANKING("원소팡 최종 랭킹 (PRIVATE)"),

    // DRILL DOWN (드릴 다운 — 60초 굴착, depth 점수)
    DRILL_DOWN_READY("드릴 다운 준비 (클라→서버: PRIVATE START 요청)"),
    DRILL_DOWN_START("드릴 다운 시작 (seed 분배)"),
    DRILL_DOWN_PROGRESS("드릴 다운 진행도 (1초 throttle, 현재 깊이)"),
    DRILL_DOWN_RANKING_UPDATE("드릴 다운 라이브 랭킹 (PRIVATE per-user, top3 + 본인 row)"),
    DRILL_DOWN_UPDATE("드릴 다운 참가자 종료 알림"),
    DRILL_DOWN_FINISH("드릴 다운 종료 보고 (60초 만료)"),
    DRILL_DOWN_END("드릴 다운 라운드 종료"),
    ;

    private final String description;
}