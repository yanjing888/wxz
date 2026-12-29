package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wuxiaozhi.config.AppProperties;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import javax.imageio.ImageIO;
import java.io.ByteArrayInputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/** HTTP contract client. Does not know the collector's language, driver or process lifecycle. */
@Service
public class AcquisitionClient {
    private final AppProperties.Acquisition config;
    private final ObjectMapper json;
    private final Map<Long, HttpClient> clients = new ConcurrentHashMap<>();

    public AcquisitionClient(AppProperties properties, ObjectMapper json) {
        this.config = properties.getAcquisition();
        this.json = json;
    }

    /** An explicit experiment route is mandatory, even when a default device exists. */
    static boolean configuredFor(AppProperties.Acquisition config, String experimentCode) {
        if (config == null || !config.isEnabled()) return false;
        if (requiresStation(config, experimentCode)) {
            return stations(config, experimentCode).keySet().stream()
                    .anyMatch(id -> id != null && id > 0 && configuredFor(config, experimentCode, id));
        }
        return configuredFor(config, experimentCode, null);
    }

    static boolean configuredFor(AppProperties.Acquisition config, String code, Long stationId) {
        try {
            route(config, code, stationId);
            return true;
        } catch (ResponseStatusException invalidConfiguration) {
            return false;
        }
    }

    static boolean requiresStation(AppProperties.Acquisition config, String code) {
        return config.getStationDevices() != null && code != null && config.getStationDevices().containsKey(code);
    }

    static Map<Long, String> stations(AppProperties.Acquisition config, String code) {
        var routes = requiresStation(config, code) ? config.getStationDevices().get(code) : null;
        return routes == null ? Map.of() : routes;
    }

    static boolean authenticated(AppProperties.Acquisition config, String code, Long stationId) {
        String token = route(config, code, stationId).device().getApiToken();
        return token != null && !token.isBlank();
    }

    // A classroom instrument cannot be shared across stations or borrowed via a legacy route.
    private static Target route(AppProperties.Acquisition config, String code, Long stationId) {
        boolean scoped = requiresStation(config, code);
        if (scoped != (stationId != null) || stationId != null && stationId < 1)
            throw unavailable("请先确认本次实验的工位");
        var profile = scoped ? stations(config, code).get(stationId)
                : config.getExperiments() == null || code == null ? null : config.getExperiments().get(code);
        Target selected = target(config, profile);
        if (config.getStationDevices() != null) {
            for (var group : config.getStationDevices().values()) {
                if (group == null) continue;
                for (var entry : group.entrySet()) {
                    if (stationId != null && stationId.equals(entry.getKey())) continue;
                    var other = config.getDevices().get(entry.getValue());
                    if (other == null || !other.isEnabled()) continue;
                    if (selected.device().getDeviceId().equals(other.getDeviceId()))
                        throw unavailable("采集设备的工位映射冲突，请联系教师");
                    Target mapped;
                    try { mapped = target(config, entry.getValue()); }
                    catch (ResponseStatusException invalidRoute) { continue; }
                    if (selected.uri().normalize().equals(mapped.uri().normalize()))
                        throw unavailable("采集接口的工位映射冲突，请联系教师");
                }
            }
        }
        return selected;
    }

    /** Diagnostic client use only. Session requests always use the experiment overload. */
    public Map<String, Object> capturePreview() {
        return capture(target(config, config.getDefaultDevice()), UUID.randomUUID(), false).preview();
    }

    public Map<String, Object> capturePreview(String experimentCode) {
        return capture(route(config, experimentCode, null), UUID.randomUUID(), false).preview();
    }

    Map<String, Object> captureStationPreview(String code, long stationId) {
        return capture(route(config, code, stationId), UUID.randomUUID(), false).preview();
    }

    CapturedImage captureOnce(String code, long stationId, UUID requestId) {
        return capture(route(config, code, stationId), requestId, true);
    }

    record CapturedImage(byte[] jpeg, String fileName, Instant capturedAt, Map<String, Object> preview) {}

    private record Target(AppProperties.AcquisitionDevice device, URI uri) {}

    private static Target target(AppProperties.Acquisition config, String profile) {
        if (!config.isEnabled()) {
            throw unavailable("仪器采集服务未启用");
        }
        AppProperties.AcquisitionDevice device = profile == null || profile.isBlank() || config.getDevices() == null
                ? null : config.getDevices().get(profile);
        if (device == null) throw unavailable("未配置该实验使用的采集设备，请检查 application.yml 中的设备配置");
        if (!device.isEnabled()) throw unavailable("该采集设备未启用");
        String deviceId = device.getDeviceId();
        if (deviceId == null || !deviceId.matches("[A-Za-z0-9_-]{1,64}")) {
            throw unavailable("未正确配置采集设备编号");
        }
        try {
            String base = device.getBaseUrl() == null ? "" : device.getBaseUrl().trim().replaceAll("/+$", "");
            URI origin = URI.create(base);
            if ((!"http".equalsIgnoreCase(origin.getScheme()) && !"https".equalsIgnoreCase(origin.getScheme()))
                    || origin.getHost() == null || origin.getRawQuery() != null || origin.getRawFragment() != null) {
                throw unavailable("采集服务地址必须是有效的 HTTP 或 HTTPS 地址，不含查询参数或片段");
            }
            String path = device.getCapturePath() == null ? "" : device.getCapturePath().trim();
            if (!path.startsWith("/") || path.startsWith("//")) {
                throw unavailable("采集接口路径必须以 / 开头，请将 IP 和端口填写在 base-url 中");
            }
            URI uri = URI.create(base + path.replace("{deviceId}", deviceId));
            if (uri.getRawFragment() != null) throw unavailable("采集接口路径不能包含片段标识 #");
            return new Target(device, uri);
        } catch (IllegalArgumentException e) {
            throw unavailable("采集服务地址或路径无效");
        }
    }

    private CapturedImage capture(Target target, UUID id, boolean automatic) {
        var device = target.device();
        String deviceId = device.getDeviceId();
        String requestId = id.toString();
        Instant startedAt = Instant.now();
        try {
            HttpRequest.Builder builder = HttpRequest.newBuilder(target.uri())
                    .timeout(Duration.ofMillis(Math.max(1, device.getCaptureTimeoutMs())))
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(Map.of("requestId", requestId))));
            if (device.getApiToken() != null && !device.getApiToken().isBlank()) {
                builder.header("Authorization", "Bearer " + device.getApiToken());
            }
            // No automatic retry: an HTTP timeout does not imply the hardware command was not executed.
            HttpClient http = clients.computeIfAbsent(Math.max(1, device.getConnectTimeoutMs()), timeout ->
                    HttpClient.newBuilder().connectTimeout(Duration.ofMillis(timeout)).build());
            HttpResponse<String> response = http.send(builder.build(), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 401 || response.statusCode() == 403) {
                throw unavailable("采集服务密钥不匹配，请检查平台与采集服务配置");
            }
            if (response.statusCode() == 409) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "设备正在采集，请稍后重试");
            }
            if (response.statusCode() != 200) {
                String message = "设备离线或采集失败，请检查采集服务及设备连接";
                try {
                    String detail = json.readTree(response.body()).path("message").asText("");
                    if (!detail.isBlank()) message = detail.substring(0, Math.min(detail.length(), 240));
                } catch (Exception ignored) { }
                throw unavailable(message);
            }
            JsonNode result = json.readTree(response.body());
            if (!"1".equals(result.path("apiVersion").asText())
                    || !requestId.equals(result.path("requestId").asText())
                    || !deviceId.equals(result.path("deviceId").asText())
                    || !"image".equals(result.path("kind").asText())
                    || !"image/jpeg".equals(result.path("contentType").asText())) {
                throw unavailable("采集服务返回的数据与本次请求不匹配");
            }
            Instant capturedAt = OffsetDateTime.parse(result.path("capturedAt").asText()).toInstant();
            if (automatic && (capturedAt.isBefore(startedAt.minusSeconds(5))
                    || capturedAt.isAfter(Instant.now().plusSeconds(5)))) {
                throw unavailable("采集端返回的图像时间异常");
            }
            String encoded = result.path("dataBase64").asText();
            if (encoded.length() > 16 * 1024 * 1024) throw unavailable("采集图像超过 12MB");
            byte[] image = Base64.getDecoder().decode(encoded);
            if (image.length < 3 || image[0] != (byte) 0xff || image[1] != (byte) 0xd8) {
                throw unavailable("采集服务未返回有效 JPEG 图像");
            }
            var decoded = ImageIO.read(new ByteArrayInputStream(image));
            if (decoded == null || decoded.getWidth() != result.path("width").asInt()
                    || decoded.getHeight() != result.path("height").asInt()) {
                throw unavailable("采集图像尺寸与结果不一致");
            }
            String name = "capture-" + requestId + ".jpg";
            if (automatic) return new CapturedImage(image, name, capturedAt, Map.of());
            Map<String, Object> body = new LinkedHashMap<>();
            // Preview is held by the browser only. Persisting the image is a
            // separate action performed when the student sends the question.
            body.put("previewDataUrl", "data:image/jpeg;base64," + encoded);
            body.put("fileName", name);
            body.put("label", device.getLabel());
            body.put("width", decoded.getWidth());
            body.put("height", decoded.getHeight());
            body.put("cameraName", result.path("deviceName").asText());
            body.put("deviceId", deviceId);
            body.put("requestId", requestId);
            body.put("capturedAt", result.path("capturedAt").asText());
            return new CapturedImage(image, name, capturedAt, body);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable("采集请求已中断");
        } catch (java.io.IOException e) {
            throw unavailable("无法连接或读取采集服务，请检查采集服务是否启动及网络连接");
        } catch (Exception e) {
            throw unavailable("采集服务配置或返回的数据无效，请检查服务日志");
        }
    }

    private static ResponseStatusException unavailable(String message) {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, message);
    }
}
