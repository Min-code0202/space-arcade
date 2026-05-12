package com.ssafy.be.global.infra.redis;

import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Component
public class RedisOperator {
    private final StringRedisTemplate redisTemplate;

    /* COMMON */
    public Set<String> getKeys(String pattern) {
        return redisTemplate.keys(pattern);
    }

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
    public String getValue(String key) {
        return redisTemplate.opsForValue().get(key);
    }

    public void setValue(String key, String value, Duration duration) {
        redisTemplate.opsForValue().set(key, value, duration);
    }

    public long increment(String key) {
        Long value = redisTemplate.opsForValue().increment(key);
        return value == null ? 0L : value;
    }

    /* Hash */
    public Map<Object, Object> getHashEntries(String key) {
        return redisTemplate.opsForHash().entries(key);
    }

    public void putHashEntries(String key, Map<String, String> entries) {
        redisTemplate.opsForHash().putAll(key, entries);
    }

    public void putHashEntry(String key, String hashKey, String value) {
        redisTemplate.opsForHash().put(key, hashKey, value);
    }

    public boolean hashHasField(String key, String field) {
        return Boolean.TRUE.equals(redisTemplate.opsForHash().hasKey(key, field));
    }

    /* Set */
    public boolean setIsMember(String key, String value) {
        return Boolean.TRUE.equals(redisTemplate.opsForSet().isMember(key, value));
    }

    public void setAdd(String key, String value) {
        redisTemplate.opsForSet().add(key, value);
    }

    public void setRemove(String key, String value) {
        redisTemplate.opsForSet().remove(key, value);
    }

    public Set<String> setMembers(String key) {
        return redisTemplate.opsForSet().members(key);
    }

    public long setSize(String key) {
        Long size = redisTemplate.opsForSet().size(key);
        return size == null ? 0 : size;
    }

    /* ZSet (Sorted Set) */
    public void zAdd(String key, double score, String member) {
        redisTemplate.opsForZSet().add(key, member, score);
    }

    public void zIncrBy(String key, double increment, String member) {
        redisTemplate.opsForZSet().incrementScore(key, member, increment);
    }

    public Set<String> zRevRange(String key, long start, long end) {
        return redisTemplate.opsForZSet().reverseRange(key, start, end);
    }

    public Set<ZSetOperations.TypedTuple<String>> zRevRangeWithScores(String key, long start, long end) {
        return redisTemplate.opsForZSet().reverseRangeWithScores(key, start, end);
    }

    /* List */
    public List<String> listRange(String key, long start, long end) {
        return redisTemplate.opsForList().range(key, start, end);
    }

    public void listRightPushAll(String key, List<String> values) {
        redisTemplate.opsForList().rightPushAll(key, values);
    }

    public void listRightPush(String key, String value) {
        redisTemplate.opsForList().rightPush(key, value);
    }

    public void listRemove(String key, String value) {
        redisTemplate.opsForList().remove(key, 0, value);
    }

    public String listIndex(String key, long index) {
        return redisTemplate.opsForList().index(key, index);
    }
}
