package com.wuxiaozhi.expert;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.nio.file.Path;
import java.time.Duration;

/** One connection per backend, opened only when the expert is requested. */
@Component
public final class ExpertConnection {
    private static final Logger log = LoggerFactory.getLogger(ExpertConnection.class);
    private final ObjectMapper json;
    private final String config;
    private final Endpoint direct;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8))
            .version(HttpClient.Version.HTTP_1_1).build();
    private SshExpertRelay relay;
    private long retryAt;
    private String expertIdError;
    private boolean closed;

    public ExpertConnection(ObjectMapper json, Environment env) {
        this.json = json;
        config = env.getProperty("octop.preview.relay-config", "");
        String key = env.getProperty("octop.preview.gateway-key", "");
        direct = new Endpoint(env.getProperty("octop.preview.base-url", "").replaceAll("/+$", ""),
                env.getProperty("octop.preview.expert-id", ""), key,
                env.getProperty("octop.preview.app-id", "wuxiaozhi"));
    }

    public record Endpoint(String baseUrl, String expertId, String gatewayKey, String appId) {
        boolean valid() {
            if (!expertId.matches("[a-zA-Z0-9_-]{1,128}") || !appId.matches("[a-zA-Z0-9_.@-]{1,128}")
                    || gatewayKey.isBlank() || gatewayKey.chars().anyMatch(c -> c < 33 || c > 126)) return false;
            try {
                URI uri = URI.create(baseUrl);
                // Plaintext is for a same-host gateway or the private SSH listener only.
                return uri.getHost() != null && uri.getUserInfo() == null && uri.getRawQuery() == null
                        && uri.getFragment() == null && uri.getPort() != 0 && uri.getPort() <= 65535
                        && ("https".equals(uri.getScheme()) || ("http".equals(uri.getScheme())
                        && ("127.0.0.1".equals(uri.getHost()) || "localhost".equalsIgnoreCase(uri.getHost())
                        || "[::1]".equals(uri.getHost()))));
            } catch (IllegalArgumentException invalid) {
                return false;
            }
        }

        public HttpRequest.Builder request(String operation) {
            return HttpRequest.newBuilder(URI.create(baseUrl + "/v1/experts/" + expertId + "/" + operation))
                    .header("Authorization", "Bearer " + gatewayKey).header("X-Octop-App", appId);
        }

        @Override public String toString() { return "ExpertEndpoint[" + expertId + "]"; }
    }

    public synchronized Endpoint endpoint() {
        if (closed) throw unavailable();
        if (config.isBlank()) {
            if (!direct.valid()) throw unavailable();
            return direct;
        }
        if (relay != null && relay.connected()) return relay.endpoint();
        if (relay != null) {
            relay.close();
            relay = null;
        }
        if (retryAt != 0 && System.nanoTime() - retryAt < 0) throw relayUnavailable();
        try {
            relay = SshExpertRelay.open(Path.of(config), json);
            retryAt = 0;
            expertIdError = null;
            log.info("Expert SSH connection established");
            return relay.endpoint();
        } catch (Exception failure) {
            retryAt = System.nanoTime() + Duration.ofSeconds(5).toNanos();
            // Never log config fragments, login payloads or SSH credentials.
            expertIdError = failure instanceof SshExpertRelay.ExpertIdException ? failure.getMessage() : null;
            if (expertIdError != null) log.warn("Check expert-relay.json: {}", expertIdError);
            else log.warn("Expert SSH unavailable ({}). Check relay settings, host key, authorization and connectivity.",
                        failure.getClass().getSimpleName());
            throw relayUnavailable();
        }
    }

    private ResponseStatusException relayUnavailable() {
        return expertIdError == null ? unavailable()
                : new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, expertIdError);
    }

    public ExpertThreads threads(String expertId) {
        Endpoint current = endpoint();
        // Never send an existing thread to a different expert after a reconnect.
        if (!current.expertId().equals(expertId)) throw unavailable();
        return new OctopThreads(json, new ExternalExpertThreads(json, current, http));
    }

    private static ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "物理专家暂不可用，请稍后重试");
    }

    @PreDestroy
    public synchronized void close() {
        closed = true;
        if (relay != null) relay.close();
    }
}
