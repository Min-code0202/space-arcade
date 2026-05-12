package com.ssafy.be.global.metrics;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.List;
import java.util.Map;

/**
 * Prometheus HTTP API(/api/v1/query) 인스턴트 쿼리 호출 래퍼.
 * 응답 vector를 (instance, value) 쌍 리스트로 변환한다.
 */
@Slf4j
@Component
public class PrometheusClient {
    private final RestTemplate restTemplate;
    private final String baseUrl;

    public PrometheusClient(@Qualifier("metricsRestTemplate") RestTemplate restTemplate,
                            @Value("${metrics.snapshot.prometheus-url}") String baseUrl) {
        this.restTemplate = restTemplate;
        this.baseUrl = baseUrl;
    }

    public List<Sample> query(String promql) {
        URI uri = UriComponentsBuilder.fromHttpUrl(baseUrl)
                .path("/api/v1/query")
                .queryParam("query", promql)
                .encode()
                .build()
                .toUri();

        QueryResponse response = restTemplate.getForObject(uri, QueryResponse.class);
        if (response == null || !"success".equals(response.status()) || response.data() == null) {
            log.warn("Prometheus query failed query={} response={}", promql, response);
            return List.of();
        }
        List<QueryResult> results = response.data().result();
        if (results == null || results.isEmpty()) {
            return List.of();
        }
        return results.stream()
                .map(r -> new Sample(
                        instanceLabel(r.metric()),
                        parseValue(r.value())
                ))
                .toList();
    }

    private String instanceLabel(Map<String, String> metric) {
        if (metric == null) return "unknown";
        return metric.getOrDefault("instance", "unknown");
    }

    private double parseValue(List<Object> value) {
        if (value == null || value.size() < 2) return 0.0;
        return Double.parseDouble(value.get(1).toString());
    }

    public record Sample(String instance, double value) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record QueryResponse(String status, QueryData data) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record QueryData(String resultType, List<QueryResult> result) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record QueryResult(Map<String, String> metric, List<Object> value) {}
}
