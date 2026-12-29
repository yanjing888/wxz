package com.wuxiaozhi.expert;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class SshExpertRelayTest {
    private final ObjectMapper json = new ObjectMapper();

    @Test void explicitExpertIdIsRequiredBeforeOpeningSsh() {
        var config = json.createObjectNode();
        assertThrows(SshExpertRelay.ExpertIdException.class, () -> SshExpertRelay.configuredExpert(config));
        for (String bad : List.of("", "  ", " foo", "a/b", "a.b", "one,two", "x".repeat(129))) {
            config.put("expertId", bad);
            assertThrows(SshExpertRelay.ExpertIdException.class, () -> SshExpertRelay.configuredExpert(config));
        }
        config.put("expertId", 42);
        assertThrows(SshExpertRelay.ExpertIdException.class, () -> SshExpertRelay.configuredExpert(config));
        config.putNull("expertId");
        assertThrows(SshExpertRelay.ExpertIdException.class, () -> SshExpertRelay.configuredExpert(config));
    }

    @Test void requiresLocalKeysAndResolvesPathsRelativeToRelayConfig(@TempDir Path dir) throws IOException {
        var key = Files.writeString(dir.resolve("gateway.key"), "dummy");
        var file = dir.resolve("expert-relay.json");
        var config = json.createObjectNode().put("expertId", "physics_2026-1")
                .put("gatewayKeyFile", "gateway.key").put("gatewayKeyPath", "/obsolete")
                .put("host", "invalid").put("username", "invalid").put("password", "obsolete");
        assertEquals("physics_2026-1", SshExpertRelay.configuredExpert(config));
        assertEquals(key, SshExpertRelay.keyFile(file, config, "gatewayKeyFile"));
        json.writeValue(file.toFile(), config);
        assertThrows(IOException.class, () -> SshExpertRelay.open(file, json));
        config.put("privateKeyPath", dir.resolve("missing").toString());
        assertThrows(IOException.class, () -> SshExpertRelay.keyFile(file, config, "privateKeyPath"));
        config.put("privateKeyPath", key.toString());
        assertEquals(key, SshExpertRelay.keyFile(file, config, "privateKeyPath"));
    }

    @Test void directConnectionsRequireAnAuthenticatedGatewayAndSecureTransport() {
        for (String address : List.of("http://localhost.example", "http://127.0.0.1@evil.example/",
                "http://x@localhost/", "http://localhost:0/", "http://localhost/?x=1",
                "file:///tmp/x", "https://bad.example#frag", "http://192.0.2.1:80")) {
            assertFalse(new ExpertConnection.Endpoint(address, "physics", "fake", "school").valid());
        }
        assertTrue(new ExpertConnection.Endpoint("https://example.org", "physics", "fake", "school").valid());
        assertFalse(new ExpertConnection.Endpoint("https://example.org", "physics", "", "school").valid());
        assertFalse(new ExpertConnection.Endpoint("https://example.org", "physics", "fake", "").valid());
        assertFalse(new ExpertConnection.Endpoint("https://example.org", "../x", "fake", "school").valid());
    }

    @Test void invalidConfigNeverFallsBackToStaleCredentials(@TempDir Path dir) throws IOException {
        var config = Files.writeString(dir.resolve("expert-relay.json"), "{\"password\":\"sensitive\"}");
        var connection = new ExpertConnection(json, new MockEnvironment()
                .withProperty("octop.preview.relay-config", config.toString())
                .withProperty("octop.preview.base-url", "http://localhost")
                .withProperty("octop.preview.expert-id", "old"));
        var error = assertThrows(ResponseStatusException.class, connection::endpoint);
        assertEquals(503, error.getStatusCode().value());
        assertTrue(error.getReason().contains("expertId"));
        assertFalse(error.getMessage().contains("sensitive"));
        assertEquals(error.getReason(), assertThrows(ResponseStatusException.class, connection::endpoint).getReason());
        connection.close();
    }

    @Test void directModeDoesNotExposeKeysOrSwitchExperts() {
        var connection = new ExpertConnection(json, new MockEnvironment()
                .withProperty("octop.preview.base-url", "http://localhost/")
                .withProperty("octop.preview.expert-id", "physics")
                .withProperty("octop.preview.gateway-key", "secret"));
        assertEquals("http://localhost", connection.endpoint().baseUrl());
        assertEquals("wuxiaozhi", connection.endpoint().appId());
        assertFalse(connection.endpoint().toString().contains("secret"));
        assertThrows(ResponseStatusException.class, () -> connection.threads("other"));
        connection.close();
        assertThrows(ResponseStatusException.class, connection::endpoint);
    }
}
