package com.ssafy.be.domain.auth.service;

import com.ssafy.be.domain.auth.dto.request.SignInRequest;
import com.ssafy.be.domain.auth.dto.response.SignInDto;
import com.ssafy.be.domain.auth.dto.response.SignInResponse;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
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

        String nickname = generateNickname(request, guestId);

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

    private String generateNickname(SignInRequest request, Long guestId) {
        String nickname = request.nickname();
        boolean isNicknameExists = guestRepository.existsNickname(nickname);

        if (isNicknameExists) {
            nickname = createNicknameCandidate(nickname, guestId);
        }

        guestRepository.saveNickname(nickname, Duration.ofMillis(refreshExpiration));
        return nickname;
    }

    private String createNicknameCandidate(String base, Long guestId) {
        String suffix = guestId.toString().substring(0, 3);
        return base + "#" + suffix;
    }
}
