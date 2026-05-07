package com.ssafy.be.domain.auth.service;

import com.ssafy.be.domain.auth.dto.request.SignInRequest;
import com.ssafy.be.domain.auth.dto.response.SignInDto;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.domain.user.util.NicknameNormalizer;
import com.ssafy.be.global.auth.jwt.support.JwtHelper;
import com.ssafy.be.global.auth.jwt.dto.JwtTokenDto;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.UUID;

@RequiredArgsConstructor
@Service
public class AuthService {
    @Value("${jwt.refresh-expiration}")
    private long refreshExpiration;
    private final GuestRepository guestRepository;
    private final JwtHelper jwtHelper;

    public SignInDto signIn(SignInRequest request) {
        Long guestId = UUID.randomUUID().getMostSignificantBits() & Long.MAX_VALUE;

        String nickname = generateUniqueNickname(
                NicknameNormalizer.withTrailingHash(request.nickname()),
                guestId
        );
        guestRepository.saveNickname(nickname, Duration.ofMillis(refreshExpiration));

        guestRepository.save(
                guestId,
                Guest.of(guestId, nickname),
                Duration.ofMillis(refreshExpiration)
        );

        JwtTokenDto guestToken = jwtHelper.createGuestToken(guestId, guestId.toString());
        return SignInDto.of(nickname, guestToken);
    }

    public JwtTokenDto reissueToken(String refreshToken) {
        return jwtHelper.reissueToken(refreshToken);
    }

    /**
     * {@code primary}는 이미 {@link NicknameNormalizer#withTrailingHash}를 거친 값.
     * 항상 {@code stem#} 뒤에 guestId 기반 3자리 접미사를 붙인다(비중복이어도 동일).
     * 동일 접미사 충돌이 드물게 나면 guestId 전체 문자열로 폴백한다.
     */
    private String generateUniqueNickname(String primary, Long guestId) {
        String candidate = shortSuffixNickname(primary, guestId);
        if (!guestRepository.existsNickname(candidate)) {
            return candidate;
        }
        String stem = NicknameNormalizer.stemBeforeTrailingHash(primary);
        return stem + "#" + guestId;
    }

    /** stem + "#" + guestId 십진 표기 앞 3자리(짧으면 왼쪽 0 패딩) */
    private String shortSuffixNickname(String primaryWithHash, Long guestId) {
        String stem = NicknameNormalizer.stemBeforeTrailingHash(primaryWithHash);
        String gid = String.valueOf(guestId);
        String suffix =
                gid.length() >= 3 ? gid.substring(0, 3) : "0".repeat(3 - gid.length()) + gid;
        return stem + "#" + suffix;
    }
}
