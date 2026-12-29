package com.wuxiaozhi.expert;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.jcraft.jsch.JSch;
import com.jcraft.jsch.JSchException;
import com.jcraft.jsch.Session;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;

/** The authenticated gateway alone is forwarded to a private, dynamically allocated loopback port. */
final class SshExpertRelay implements AutoCloseable {
    private final Session ssh;
    private final ExpertConnection.Endpoint endpoint;

    private SshExpertRelay(Session ssh, ExpertConnection.Endpoint endpoint) {
        this.ssh = ssh;
        this.endpoint = endpoint;
    }

    static SshExpertRelay open(Path file, ObjectMapper json) throws IOException, JSchException {
        JsonNode config;
        try (var stream = Files.newInputStream(file)) {
            config = json.readTree(readLimited(stream, 65536));
        }
        String expert = configuredExpert(config);
        String name = required(config, "username");
        String host = required(config, "host");
        Path privateKey = keyFile(file, config, "privateKeyPath");
        Path keyPath = keyFile(file, config, "gatewayKeyFile");
        String app = config.path("appId").asText("wuxiaozhi");
        String key;
        try (var stream = Files.newInputStream(keyPath)) {
            key = new String(readLimited(stream, 8192), StandardCharsets.UTF_8).strip();
        }
        if (!new ExpertConnection.Endpoint("http://127.0.0.1", expert, key, app).valid())
            throw new IOException("Invalid gateway identity");
        int port = port(config, "sshPort", 22);
        int remote = port(config, "remotePort", -1);
        String pin = Base64.getEncoder().encodeToString(Base64.getDecoder().decode(required(config, "hostKey")));
        JSch jsch = new JSch();
        jsch.addIdentity(privateKey.toString());
        // Use only the configured key, independent of the OS account's known_hosts and SSH agent.
        jsch.setKnownHosts(new ByteArrayInputStream(("wxz-gateway ssh-ed25519 " + pin + "\n")
                .getBytes(StandardCharsets.US_ASCII)));
        Session session = jsch.getSession(name, host, port);
        session.setHostKeyAlias("wxz-gateway");
        session.setConfig("StrictHostKeyChecking", "yes");
        session.setConfig("server_host_key", "ssh-ed25519");
        session.setConfig("PreferredAuthentications", "publickey");
        session.setDaemonThread(true);
        session.setServerAliveInterval(30_000);
        session.setServerAliveCountMax(2);
        try {
            session.connect(10_000);
            int local = session.setPortForwardingL("127.0.0.1", 0, "127.0.0.1", remote, null, 10_000);
            return new SshExpertRelay(session,
                    new ExpertConnection.Endpoint("http://127.0.0.1:" + local, expert, key, app));
        } catch (JSchException | RuntimeException e) {
            session.disconnect();
            throw e;
        }
    }

    static byte[] readLimited(InputStream stream, int limit) throws IOException {
        byte[] data = stream.readNBytes(limit + 1);
        if (data.length > limit) throw new IOException("Expert response too large");
        return data;
    }

    private static String required(JsonNode config, String field) throws IOException {
        String value = config.path(field).textValue();
        if (value == null || value.isBlank()) throw new IOException("Missing expert setting");
        return value;
    }

    private static int port(JsonNode config, String field, int fallback) throws IOException {
        int value = config.has(field) ? config.path(field).asInt(-1) : fallback;
        if (value < 1 || value > 65535) throw new IOException("Invalid expert port");
        return value;
    }

    /** Only these fixed, credential-free configuration errors may be shown to users. */
    static final class ExpertIdException extends IOException {
        private ExpertIdException(String message) { super(message); }
    }

    static String configuredExpert(JsonNode config) throws ExpertIdException {
        JsonNode value = config.path("expertId");
        if (value.isMissingNode() || value.isNull() || value.isTextual() && value.textValue().isBlank())
            throw new ExpertIdException("物理专家未配置，请联系管理员设置 expertId");
        if (!value.isTextual() || !value.textValue().matches("[a-zA-Z0-9_-]{1,128}"))
            throw new ExpertIdException("物理专家的 expertId 格式无效，请联系管理员检查配置");
        return value.textValue();
    }

    static Path keyFile(Path file, JsonNode config, String field) throws IOException {
        Path path = file.toAbsolutePath().resolveSibling(required(config, field)).normalize();
        if (!Files.isRegularFile(path)) throw new IOException("Missing local key file");
        return path;
    }

    boolean connected() { return ssh.isConnected(); }
    ExpertConnection.Endpoint endpoint() { return endpoint; }

    @Override public void close() {
        ssh.disconnect();
    }
}
