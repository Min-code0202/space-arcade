package com.ssafy.be.global.auth.security.filter;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.ssafy.be.domain.auth.exception.AuthErrorType;
import com.ssafy.be.global.response.error.BaseErrorType;
import com.ssafy.be.global.response.error.ErrorResponse;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.MalformedJwtException;
import io.jsonwebtoken.security.SignatureException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@Component
@RequiredArgsConstructor
public class JwtExceptionFilter extends OncePerRequestFilter {
    private final ObjectMapper objectMapper;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain) throws ServletException, IOException {
        try {
            filterChain.doFilter(request, response);
        }catch (AuthenticationCredentialsNotFoundException e){
            setJwtExceptionResponse(response, AuthErrorType.FAILED_AUTHENTICATION);
        } catch (ExpiredJwtException e) {
            setJwtExceptionResponse(response, AuthErrorType.EXPIRED_TOKEN);
        } catch (MalformedJwtException e) {
            setJwtExceptionResponse(response, AuthErrorType.MALFORMED_ACCESS_TOKEN);
        } catch (SignatureException e) {
            setJwtExceptionResponse(response, AuthErrorType.INVALID_ACCESS_TOKEN);
        } catch (JwtException e) {
            setJwtExceptionResponse(response, AuthErrorType.UNKNOWN_TOKEN_ERROR);
        }
    }

    private void setJwtExceptionResponse(HttpServletResponse response, BaseErrorType errorType) throws IOException {
        ErrorResponse errorResponse = ErrorResponse.from(errorType);
        String messageBody = objectMapper.writeValueAsString(errorResponse);

        response.setStatus(HttpStatus.UNAUTHORIZED.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write(messageBody);
    }
}