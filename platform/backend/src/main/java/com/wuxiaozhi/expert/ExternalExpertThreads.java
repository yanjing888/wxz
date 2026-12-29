package com.wuxiaozhi.expert;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.io.IOException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/** Same gateway client for the SSH tunnel and directly reachable HTTPS deployments. */
final class ExternalExpertThreads implements OctopThreads.Request {
    private final ObjectMapper json;
    private final ExpertConnection.Endpoint endpoint;
    private final HttpClient http;

    ExternalExpertThreads(ObjectMapper json, ExpertConnection.Endpoint endpoint, HttpClient http) {
        this.json = json;
        this.endpoint = endpoint;
        this.http = http;
    }

    @Override public JsonNode send(String operation, ExpertThreads.Scope scope, String threadId) throws IOException {
        boolean create = "threads".equals(operation);
        var builder = endpoint.request(operation).header("X-User-Id", scope.owner())
                .header("X-Conversation-Id", scope.conversationId())
                .timeout(Duration.ofSeconds(create ? 30 : 60));
        if (threadId != null) builder.header("X-Thread-Id", threadId);
        if (create) builder.header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString("{}"));
        try {
            var response = http.send(builder.build(), HttpResponse.BodyHandlers.ofByteArray());
            int status = response.statusCode();
            if (status == 404 || status == 409) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "专家会话不匹配，请重新选择对话");
            }
            if (status == 403) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "专家网关未授权，请联系管理员");
            }
            if (status == 503) {
                String detail = json.readTree(response.body()).path("detail").asText("");
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, switch (detail) {
                    case "专家记忆隔离未就绪，请联系管理员", "专家工具隔离未就绪，请联系管理员" -> detail;
                    default -> "专家服务暂不可用，请联系管理员";
                });
            }
            if (status != 200 && !(create && status == 201)) throw new IOException("Gateway request failed");
            var data = json.readTree(response.body());
            if (data == null || !data.isObject()) throw new IOException("Invalid gateway response");
            return data;
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IOException("Gateway request interrupted", interrupted);
        }
    }
}
