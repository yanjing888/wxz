package com.wuxiaozhi.controller;

import com.wuxiaozhi.controller.OctopPreviewController.PreviewQuestion;
import com.wuxiaozhi.service.ExpertCaptureService;
import com.wuxiaozhi.service.LabSessionService;
import com.wuxiaozhi.service.PhysicsLabService;
import org.springframework.web.server.ResponseStatusException;

import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import javax.imageio.ImageIO;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** One authenticated socket, one immutable scope. No target IDs come from MCP. */
final class MentorDataTurn {
    private final long user;
    private final PreviewQuestion question;
    private final List<String> allowed;
    private final LabSessionService labs;
    private final PhysicsLabService simulations;
    private final ExpertCaptureService capture;
    private final UUID shutter = UUID.randomUUID();
    private final Instant expires = Instant.now().plusSeconds(120);
    private final Set<String> used = new HashSet<>();

    MentorDataTurn(long user, PreviewQuestion question, List<String> allowed,
                   LabSessionService labs, PhysicsLabService simulations, ExpertCaptureService capture) {
        this.user = user;
        this.question = question;
        this.allowed = List.copyOf(allowed);
        this.labs = labs;
        this.simulations = simulations;
        this.capture = capture;
    }

    static List<String> permissions(long user, PreviewQuestion q, String mode, ExpertCaptureService capture) {
        if (!"craft".equals(mode) || (q.mcpServers() != null && !q.mcpServers().contains("wxz-data")))
            return List.of();
        if (q.labSessionId() == null) {
            return q.attemptId() != null && Boolean.TRUE.equals(q.autoSimulationProgress())
                    && !Boolean.TRUE.equals(q.includeSimulationProgress()) ? List.of("wxz_simulation") : List.of();
        }
        if (q.stepId() == null) return List.of();
        var names = new ArrayList<>(List.of("wxz_current_step", "wxz_instrument"));
        if (Boolean.TRUE.equals(q.autoReadings()) && !Boolean.TRUE.equals(q.includeReadings()))
            names.add("wxz_readings");
        if (Boolean.TRUE.equals(q.autoCapture()) && (q.attachmentIds() == null || q.attachmentIds().isEmpty())
                && q.autoCaptureRevision() != null && !q.autoCaptureRevision().isBlank()) {
            var status = capture.status(q.labSessionId(), user, q.stepId());
            if (status.available() && q.autoCaptureRevision().equals(status.stationRevision())) names.add("wxz_capture");
        }
        return List.copyOf(names);
    }

    synchronized Map<String, Object> request(String name) {
        if (!allowed.contains(name) || !used.add(name))
            return failure("本轮未获授权或已经查询，请勿重试。");
        var q = question;
        try {
            if ("wxz_simulation".equals(name)) {
                labs.expertStudyContext(user, q.experimentCode(), "");
                return text(simulations.mentorProgress(user, q.experimentCode(), q.attemptId().toString(), true));
            }
            // Recheck assignment, active session, assessment gate and exact step at call time.
            if ("wxz_readings".equals(name)) {
                return text(labs.expertReadings(q.labSessionId(), user, q.stepId(), q.message()));
            }
            var context = labs.expertContext(q.labSessionId(), user, q.stepId(), false, q.message());
            return switch (name) {
                case "wxz_current_step" -> text(context.lines().limit(4).collect(java.util.stream.Collectors.joining("\n")));
                case "wxz_instrument" -> {
                    var status = capture.status(q.labSessionId(), user, q.stepId());
                    String guidance = context.lines().filter(line -> line.startsWith("采集条件：")).findFirst().orElse("");
                    yield text(guidance + "\n" + (status.available() ? "当前工位已配置按需拍照。" : status.reason())
                            + "配置情况不代表设备在线，也不代表已授权抓拍或获取数值。");
                }
                case "wxz_capture" -> {
                    if (!expires.isAfter(Instant.now())) yield failure("拍照授权已过期，请重新确认。");
                    var photo = capture.capture(q.labSessionId(), user, q.stepId(), shutter, expires,
                            Boolean.TRUE.equals(q.autoCapture()), q.autoCaptureRevision());
                    var preview = previewJpeg(photo.jpeg());
                    if (preview.length == 0) yield failure("照片无法用于观察，请自行上传清晰的局部图片。");
                    yield Map.of("text", "当前工位的仪器照片，拍摄时间 " + photo.capturedAt()
                            + "。预览图仅供观察，刻度不清时请学生核对，不能作为正式读数。", "image_base64", Base64.getEncoder().encodeToString(preview));
                }
                default -> failure("未知数据工具。");
            };
        } catch (ResponseStatusException e) {
            return failure("wxz_readings".equals(name) && e.getStatusCode().value() == 400
                    ? "本步暂无可提供的正式读数，请先保存并核对当前步骤。"
                    : "实验、权限或设备状态发生变化，请刷新后核对。");
        } catch (RuntimeException e) {
            return failure("本次查询未成功，请先手工核对，不能据此判断实验结果。");
        }
    }

    /** Drop EXIF metadata and fit the base64 preview in the gateway's 1 MiB frame. */
    static byte[] previewJpeg(byte[] jpeg) {
        try {
            var original = ImageIO.read(new ByteArrayInputStream(jpeg));
            if (original == null) return new byte[0];
            int side = Math.max(original.getWidth(), original.getHeight());
            for (int bound : new int[]{1920, 1440, 1080, 800, 600}) {
                double scale = Math.min(1.0, (double) bound / side);
                int w = Math.max(1, (int) Math.round(original.getWidth() * scale));
                int h = Math.max(1, (int) Math.round(original.getHeight() * scale));
                var image = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
                var g = image.createGraphics();
                try {
                    g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
                    g.drawImage(original, 0, 0, w, h, null);
                } finally {
                    g.dispose();
                }
                var buffer = new ByteArrayOutputStream();
                if (ImageIO.write(image, "jpeg", buffer) && buffer.size() <= 640 * 1024) return buffer.toByteArray();
            }
        } catch (IOException ignored) {
            // Return no image. Do not forward device diagnostics.
        }
        return new byte[0];
    }

    private static Map<String, Object> text(String text) { return Map.of("text", text.strip()); }
    private static Map<String, Object> failure(String text) { return Map.of("error", true, "text", text); }
}
