package com.wuxiaozhi.service;

import com.wuxiaozhi.config.AppProperties;
import com.wuxiaozhi.dto.experiment.StepCollectionCapabilities;
import com.wuxiaozhi.entity.LabSession;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/** Session-scoped instrument capabilities. Only the trusted tutor bridge can request an automatic capture. */
@Service
@Transactional(isolation = Isolation.READ_COMMITTED)
public class ExpertCaptureService {
    private final LabSessionService labs;
    private final ExperimentConfigService experiments;
    private final ProcessAssessmentService assessment;
    private final AcquisitionClient camera;
    private final StationCaptureAccess stations;
    private final AppProperties.Acquisition config;
    private final Map<UUID, Instant> consumed = new HashMap<>();

    public ExpertCaptureService(LabSessionService labs, ExperimentConfigService experiments,
                                ProcessAssessmentService assessment, AcquisitionClient camera,
                                StationCaptureAccess stations, AppProperties properties) {
        this.labs = labs;
        this.experiments = experiments;
        this.assessment = assessment;
        this.camera = camera;
        this.stations = stations;
        this.config = properties.getAcquisition();
    }

    public record Status(boolean available, String reason, String stationRevision) {}
    public record Photo(byte[] jpeg, String fileName, Instant capturedAt) {}
    public record CollectionView(boolean manualEntry, boolean scaleReading, boolean ccdCapture,
                                 boolean simulatedDevice, boolean simulationOnly, boolean requiresStation,
                                 boolean autoCapture, String autoCaptureReason, String stationRevision) {}
    private record Access(String code, StepCollectionCapabilities step, boolean scoped,
                          StationCaptureAccess.Binding binding, Status status) {
        boolean manual() { return step.ccdCapture() && (!scoped || binding != null && binding.valid()); }
    }

    public Status status(Long sessionId, Long userId, int stepId) {
        return access(sessionId, userId, stepId, false).status();
    }

    public CollectionView collection(Long sessionId, Long userId, int stepId) {
        var access = access(sessionId, userId, stepId, false);
        var step = access.step();
        var status = access.status();
        return new CollectionView(step.manualEntry(), step.scaleReading(), access.manual(), step.simulatedDevice(),
                step.simulationOnly(), access.scoped(), status.available(), status.reason(), status.stationRevision());
    }

    public Map<String, Object> manualPreview(Long sessionId, Long userId, int stepId) {
        var access = access(sessionId, userId, stepId, true);
        if (!access.manual()) throw denied(access.status().reason());
        return access.scoped() ? camera.captureStationPreview(access.code(), access.binding().stationId())
                : camera.capturePreview(access.code());
    }

    public Photo capture(Long sessionId, Long userId, int stepId, UUID requestId, Instant expiresAt,
                         boolean consent, String expectedRevision) {
        if (!consent || expectedRevision == null || expectedRevision.isBlank())
            throw denied("请先确认允许本次拍摄");
        consume(requestId, expiresAt);
        var access = access(sessionId, userId, stepId, true);
        if (!access.status().available()) throw denied(access.status().reason());
        if (!expectedRevision.equals(access.status().stationRevision()))
            throw denied("工位绑定已变化，请重新确认拍摄");
        checkValid(access.binding(), expiresAt);
        AcquisitionClient.CapturedImage result;
        try {
            result = camera.captureOnce(access.code(), access.binding().stationId(), requestId);
        } catch (ResponseStatusException unavailable) {
            // A collector error may contain private device or network details. Never forward it to the model.
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "本次未取得有效仪器图像，请手动拍照或上传");
        }
        checkValid(access.binding(), expiresAt);
        return new Photo(result.jpeg(), result.fileName(), result.capturedAt());
    }

    private Access access(Long sessionId, Long userId, int stepId, boolean capture) {
        var session = labs.requireExpertSession(sessionId, userId);
        String code = session.getExperimentCode();
        boolean scoped = AcquisitionClient.requiresStation(config, code);
        if (capture && scoped) session = stations.lockSession(sessionId);
        requireStep(session, userId, code, stepId);
        var experiment = experiments.getByCode(code);
        var step = experiment.getSteps() == null ? null : experiment.getSteps().get(String.valueOf(stepId));
        var caps = experiments.collectionFor(experiment, step);
        if (!caps.ccdCapture() || caps.simulatedDevice() || caps.simulationOnly()) {
            return new Access(code, caps, scoped, null, new Status(false, "本步未开放仪器拍照，可手动添加照片", ""));
        }
        assessment.requireAccessible(session, stepId);
        if (!scoped) return new Access(code, caps, false, null, new Status(false, "本实验仅支持手动拍摄", ""));
        var binding = stations.resolve(session, capture);
        if (!binding.valid()) return new Access(code, caps, true, binding,
                new Status(false, binding.reason().isBlank() ? "请重新确认工位" : binding.reason(), ""));
        boolean enabled = config.isAutomaticEnabled() && AcquisitionClient.authenticated(config, code, binding.stationId());
        var status = new Status(enabled, enabled ? "工位已绑定，允许后可拍摄一次" : "本工位仅支持手动拍摄",
                enabled ? binding.revision() : "");
        return new Access(code, caps, true, binding, status);
    }

    private static void requireStep(LabSession session, Long userId, String code, int stepId) {
        if (stepId < 1 || session.getActiveStep() != stepId || !userId.equals(session.getUserId())
                || !code.equals(session.getExperimentCode()) || !"ACTIVE".equals(session.getStatus())
                || session.isHistoryArchived()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "实验步骤已变化，请刷新实验台后再拍摄");
        }
    }

    // In-memory only, like the short-lived tool grant. Failures also consume the request, with no retries.
    private synchronized void consume(UUID id, Instant expiresAt) {
        var now = Instant.now();
        if (id == null || expiresAt == null || !now.isBefore(expiresAt) || expiresAt.isAfter(now.plusSeconds(120)))
            throw denied("本次拍摄授权无效或已过期");
        consumed.values().removeIf(expiry -> !now.isBefore(expiry));
        if (consumed.size() >= 8192 || consumed.putIfAbsent(id, expiresAt) != null)
            throw denied("本次拍摄请求不可重复使用");
    }

    private static void checkValid(StationCaptureAccess.Binding binding, Instant expiresAt) {
        if (!binding.valid() || !Instant.now().isBefore(expiresAt)) throw denied("本次拍摄授权或工位绑定已过期");
    }

    private static ResponseStatusException denied(String reason) {
        return new ResponseStatusException(HttpStatus.FORBIDDEN, reason);
    }
}
