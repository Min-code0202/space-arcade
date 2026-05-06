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
     */
    private String generateUniqueNickname(String primary, Long guestId) {
        if (!guestRepository.existsNickname(primary)) {
            return primary;
        }
        return createNicknameCandidate(primary, guestId);
    }

    private String createNicknameCandidate(String primaryWithHash, Long guestId) {
        String stem = NicknameNormalizer.stemBeforeTrailingHash(primaryWithHash);
        String gid = String.valueOf(guestId);
        String suffix = gid.length() >= 3 ? gid.substring(0, 3) : gid;
        return stem + "#" + suffix;
    }
}
