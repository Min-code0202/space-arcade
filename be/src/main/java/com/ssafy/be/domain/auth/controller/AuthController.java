package com.ssafy.be.domain.auth.controller;

import com.ssafy.be.domain.auth.api.AuthApi;
import com.ssafy.be.domain.auth.dto.request.SignInRequest;
import com.ssafy.be.domain.auth.dto.response.SignInDto;
import com.ssafy.be.domain.auth.dto.response.SignInResponse;
import com.ssafy.be.domain.auth.exception.AuthErrorType;
import com.ssafy.be.domain.auth.service.AuthService;
import com.ssafy.be.global.auth.jwt.dto.JwtTokenDto;
import com.ssafy.be.global.auth.util.CookieUtil;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.global.response.success.SuccessResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;

import static com.ssafy.be.global.auth.jwt.constants.JwtConstants.*;
import static org.springframework.http.HttpHeaders.*;

@RequiredArgsConstructor
@RequestMapping("/api/v1/auth")
@RestController
public class AuthController implements AuthApi {
    private final AuthService authService;

    @Override
    @PostMapping("/sign-in")
    public ResponseEntity<?> signIn(@RequestBody @Valid SignInRequest request) {
        SignInDto signInDto = authService.signIn(request);
        return buildTokenResponse(
                signInDto.jwtTokenDto(),
                SignInResponse.of(signInDto.nickname())
        );
    }

    @Override
    @PostMapping("/reissue")
    public ResponseEntity<?> reissueToken(@CookieValue(name = REFRESH_TOKEN_COOKIE_KEY, required = false) String refreshToken) {
        if (refreshToken == null) {
            throw new BusinessException(AuthErrorType.COOKIE_NOT_FOUND);
        }
        JwtTokenDto jwtTokenDto = authService.reissueToken(refreshToken);
        return buildTokenResponse(jwtTokenDto, null);
    }

    public ResponseEntity<?> buildTokenResponse(JwtTokenDto jwtTokenDto, Object data) {
        ResponseCookie cookie = CookieUtil.createCookie(REFRESH_TOKEN_COOKIE_KEY, jwtTokenDto.refreshToken(), Duration.ofDays(7).toSeconds());

        return ResponseEntity.ok()
                .header(AUTHORIZATION, ACCESS_TOKEN_HEADER_PREFIX + jwtTokenDto.accessToken())
                .header(SET_COOKIE, cookie.toString())
                .body(SuccessResponse.from(data));
    }
}
