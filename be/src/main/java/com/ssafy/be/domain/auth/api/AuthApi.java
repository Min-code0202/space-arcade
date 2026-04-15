package com.ssafy.be.domain.auth.api;

import com.ssafy.be.domain.auth.dto.request.SignInRequest;
import com.ssafy.be.domain.auth.dto.response.SignInResponse;
import com.ssafy.be.global.auth.jwt.constants.JwtConstants;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

@Tag(name = "Auth", description = "인증 API")
public interface AuthApi {

    @Operation(
            summary = "로그인",
            description = "닉네임으로 게스트 세션을 발급합니다. "
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "로그인 성공",
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = SignInResponse.class)
                    )
            ),
    })
    @PostMapping("/sign-in")
    ResponseEntity<?> signIn(
            @Parameter(
                    description = "로그인 요청 JSON",
                    required = true,
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = SignInRequest.class)
                    )
            )
            @RequestBody @Valid SignInRequest request
    );

    @Operation(
            summary = "토큰 재발급",
            description = "쿠키의 리프레시 토큰으로 액세스·리프레시 토큰을 재발급합니다. "
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "재발급 성공"),
    })
    @PostMapping("/reissue")
    ResponseEntity<?> reissueToken(
            @Parameter(
                    name = JwtConstants.REFRESH_TOKEN_COOKIE_KEY,
                    in = ParameterIn.COOKIE,
                    description = "리프레시 토큰 쿠키",
                    required = true
            )
            @CookieValue(name = JwtConstants.REFRESH_TOKEN_COOKIE_KEY, required = false) String refreshToken
    );
}
