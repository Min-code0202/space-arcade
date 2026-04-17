package com.ssafy.be.global.auth.security.filter;

import com.ssafy.be.global.auth.jwt.support.JwtTokenAuthenticator;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Arrays;

import static com.ssafy.be.global.auth.security.constants.SecurityConstants.PUBLIC_ENDPOINTS;
import static org.springframework.http.HttpHeaders.AUTHORIZATION;

@Slf4j
@Component
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {
    private final JwtTokenAuthenticator jwtTokenAuthenticator;
    private final AntPathMatcher antPathMatcher = new AntPathMatcher();

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain) throws ServletException, IOException {
        String authHeader = request.getHeader(AUTHORIZATION);

        if (isNotValidAuthHeader(authHeader)) {
            filterChain.doFilter(request, response);
            return;
        }

        Authentication authentication = jwtTokenAuthenticator.attemptAuthentication(authHeader);
        SecurityContextHolder.getContext().setAuthentication(authentication);

        filterChain.doFilter(request, response);
    }

    private static boolean isNotValidAuthHeader(String authHeader) {
        return authHeader == null || authHeader.isBlank();
    }

    private boolean isPublicResource(HttpServletRequest request) {
        String requestURI = request.getRequestURI();

        return Arrays.stream(PUBLIC_ENDPOINTS)
                .anyMatch(pattern -> antPathMatcher.match(pattern, requestURI));
    }
}
