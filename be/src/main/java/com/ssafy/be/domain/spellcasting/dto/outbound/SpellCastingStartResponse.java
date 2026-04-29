package com.ssafy.be.domain.spellcasting.dto.outbound;

/**
 * SPELL_CASTING_START envelope payload (S → C, PRIVATE).
 *
 * 클라가 SPELL_CASTING_JOIN 송신 후 회신으로 받음.
 * 모든 플레이어에게 동일한 seed를 내려줘서 동일 시퀀스를 풀게 한다 (멀티 공정성).
 */
public record SpellCastingStartResponse(
        String matchId,
        long serverNow,
        long scheduledStartAt,
        int durationSec,
        long seed,
        int comboCap,
        int sequenceLengthBase,
        int sequenceLengthMax,
        int sequenceLengthStepDivisor
) {}
