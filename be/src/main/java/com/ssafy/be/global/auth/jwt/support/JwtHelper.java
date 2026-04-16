package com.ssafy.be.global.auth.jwt.support;

import com.ssafy.be.domain.auth.exception.AuthErrorType;
import com.ssafy.be.global.auth.jwt.dto.JwtTokenDto;
import com.ssafy.be.global.auth.jwt.repository.RefreshTokenRepository;
import com.ssafy.be.global.auth.util.CookieUtil;
import com.ssafy.be.global.exception.BusinessException;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import static com.ssafy.be.domain.user.model.type.UserType.*;
import static com.ssafy.be.global.auth.jwt.constants.JwtConstants.REFRESH_TOKEN_COOKIE_KEY;

@Component
@RequiredArgsConstructor
public class JwtHelper {
    private final JwtProvider jwtProvider;
    private final RefreshTokenRepository refreshTokenRepository;

    public JwtTokenDto createUserToken(Long userId, String username) {
        return createToken(userId, username, USER.name());
    }

    public JwtTokenDto createGuestToken(Long userId, String username) {
        return createToken(userId, username, GUEST.name());
    }

    private JwtTokenDto createToken(Long userId, String username, String userType) {
        String accessToken = jwtProvider.createAccessToken(username, userId, userType);
        String refreshToken = jwtProvider.createRefreshToken(username, userId, userType);

        refreshTokenRepository.save(userId, refreshToken);
        return JwtTokenDto.of(accessToken,refreshToken);
    }

    public JwtTokenDto reissueToken(String refreshToken) {
        Long userId = jwtProvider.getUserId(refreshToken);

        if (!refreshTokenRepository.existsBy(userId)) {
            throw new BusinessException(AuthErrorType.EXPIRED_TOKEN);
        }

        refreshTokenRepository.delete(userId);

        String username = jwtProvider.getUsername(refreshToken);
        String userType = jwtProvider.getUserType(refreshToken);

        String newAccessToken = jwtProvider.createAccessToken(username, userId, userType);
        String newRefreshToken = jwtProvider.createRefreshToken(username, userId, userType);

        refreshTokenRepository.save(userId, newRefreshToken);

        return JwtTokenDto.of(newAccessToken, newRefreshToken);
    }

    public void deleteRefreshToken(String refreshToken, HttpServletResponse response) {
        Long userId = jwtProvider.getUserId(refreshToken);
        CookieUtil.deleteCookie(REFRESH_TOKEN_COOKIE_KEY, response);
        refreshTokenRepository.delete(userId);
    }
}
