package com.ssafy.be.global.infra.redis;

import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Component
public class RedisOperator {
    private final StringRedisTemplate redisTemplate;

    /* COMMON */
    public boolean containsKey(String key) {
        return Boolean.TRUE.equals(redisTemplate.hasKey(key));
    }

    public void delete(String key) {
        redisTemplate.delete(key);
    }

    public void setExpire(String key, long timeout, TimeUnit unit) {
        redisTemplate.expire(key, timeout, unit);
    }

    /* String */
    public void setValue(String key, String value, Duration duration) {
        redisTemplate.opsForValue().set(key, value, duration);
    }

    public String getValue(String key) {
        return redisTemplate.opsForValue().get(key);
    }

    /* Hash */
    public void putHashEntries(String key, Map<String, String> entries) {
        redisTemplate.opsForHash().putAll(key, entries);
    }

    /* List */
    public void listRightPushAll(String key, List<String> values) {
        redisTemplate.opsForList().rightPushAll(key, values);
    }
}
