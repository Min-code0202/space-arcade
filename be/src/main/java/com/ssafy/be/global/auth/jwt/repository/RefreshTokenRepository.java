package com.ssafy.be.global.auth.jwt.repository;

import com.ssafy.be.global.auth.jwt.constants.JwtConstants;
import com.ssafy.be.global.infra.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Repository;

import java.time.Duration;

@RequiredArgsConstructor
@Repository
public class RefreshTokenRepository {
    @Value("${jwt.refresh-expiration}")
    private long refreshExpiration;

    private final RedisOperator redisOperator;

    public void save(Long userId, String refreshToken) {
        String key = JwtConstants.getRefreshTokenKey(userId);
        redisOperator.setValue(key, refreshToken, Duration.ofMillis(refreshExpiration));
    }

    public boolean existsBy(Long userId) {
        String key = JwtConstants.getRefreshTokenKey(userId);
        return redisOperator.containsKey(key);
    }

    public void delete(Long userId) {
        String key = JwtConstants.getRefreshTokenKey(userId);
        redisOperator.delete(key);
    }
}
