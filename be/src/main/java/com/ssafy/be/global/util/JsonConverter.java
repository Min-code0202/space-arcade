package com.ssafy.be.global.util;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.global.response.error.BaseErrorType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;


@RequiredArgsConstructor
@Component
public class JsonConverter {
    private final ObjectMapper objectMapper;

    // Object -> JSON
    public String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("JSON 직렬화에 실패했습니다.", e);
        }
    }

    // JSON -> Object
    public <T> T fromJson(String json, Class<T> type) {
        try {
            return objectMapper.readValue(json, type);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("JSON 역직렬화에 실패했습니다.", e);
        }
    }

    // JSON -> Object
    public <T> T fromJson(String json, TypeReference<T> typeRef) {
        try {
            return objectMapper.readValue(json, typeRef);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("JSON 역직렬화에 실패했습니다.", e);
        }
    }

    // Object -> Object
    public <T> T convert(Object value, Class<T> type) {
        if (value instanceof String str) {
            return fromJson(str, type);
        }
        return objectMapper.convertValue(value, type);
    }

    // Object -> Object
    public <T> T convert(Object value, TypeReference<T> typeRef) {
        if (value instanceof String str) {
            return fromJson(str, typeRef);
        }
        return objectMapper.convertValue(value, typeRef);
    }

    public void validateJson(String str, BaseErrorType errorType) {
        try {
            objectMapper.readTree(str); // JSON 문법만 검증
        } catch (JsonProcessingException e) {
            throw new BusinessException(errorType);
        }
    }
}