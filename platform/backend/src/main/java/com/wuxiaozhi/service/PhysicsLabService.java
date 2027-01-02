package com.wuxiaozhi.service;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wuxiaozhi.entity.*;
import com.wuxiaozhi.entity.PhysicsLabAttempt.Header;
import com.wuxiaozhi.entity.PhysicsLabAttempt.Status;
import com.wuxiaozhi.repository.*;
import com.wuxiaozhi.service.PhysicsLabScoring.Grade;
import com.wuxiaozhi.service.PhysicsLabScoring.Item;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;

import static org.springframework.http.HttpStatus.*;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PhysicsLabService {
    private final UserRepository users;
    private final StudentExperimentAssignmentRepository assignments;
    private final StudentExperimentProgressRepository progress;
    private final PhysicsLabAttemptRepository attempts;
    private final ExperimentConfigService experiments;
    private final StudentExperimentAccessService access;
    private final ClassRosterService roster;
    private final PhysicsLabScoring scoring;
    private final ObjectMapper mapper;

    public record Summary(String id, Long userId, String studentClass, String experimentCode, int attemptNo,
                          long revision, Status status, boolean passed, Integer score, int completedSteps,
                          int totalSteps, LocalDateTime startedAt, LocalDateTime updatedAt,
                          LocalDateTime submittedAt, int durationSeconds, int recordCount,
                          int violationCount, List<Item> rubric) {}
    public record Detail(@JsonUnwrapped Summary summary, JsonNode result) {}
    public record History(List<Summary> attempts, Detail active) {}

    /** Resolve the active attempt on the server. Never send raw event logs, spectra, grades or identifiers. */
    public String mentorProgress(Long userId, String code, String attemptId, boolean includeProgress) {
        var current = attempts.findTopByAssignmentIdOrderByAttemptNoDesc(assignment(userId, code).getId())
                .filter(row -> userId.equals(row.userId()) && code.equals(row.experimentCode()) && attemptId.equals(row.id())
                        && row.status() != Status.SUBMITTED)
                .orElseThrow(() -> new ResponseStatusException(CONFLICT, "当前仿真轮次已变化，请刷新后重试"));
        if (!includeProgress) return "";
        var saved = summary(current);
        return "\n本轮仿真摘要（仅本轮已同步的计数，不能据此推测步号或结果）\n必做项完成 "
                + saved.completedSteps() + "/" + saved.totalSteps() + "，记录数 " + saved.recordCount() + "。";
    }

    /** The task list only needs the most recent header, never a student's raw spectra. */
    java.util.Optional<Summary> latest(Long assignmentId) {
        return attempts.findTopByAssignmentIdOrderByAttemptNoDesc(assignmentId).map(this::summary);
    }

    public History history(Long userId, String code) {
        var task = assignment(userId, code);
        var rows = attempts.findByAssignmentIdOrderByAttemptNoDesc(task.getId()).stream().map(this::summary).toList();
        Detail active = null;
        if (!rows.isEmpty() && rows.get(0).status() != Status.SUBMITTED) {
            active = detail(attempts.findByIdAndAssignmentId(rows.get(0).id(), task.getId()).orElseThrow());
        }
        return new History(rows, active);
    }

    @Transactional
    public Detail start(Long userId, String code) {
        var task = writableTask(userId, code);
        var last = attempts.findFirstByAssignmentIdOrderByAttemptNoDesc(task.getId()).orElse(null);
        if (last != null && last.getStatus() != Status.SUBMITTED) return detail(last);
        var row = new PhysicsLabAttempt();
        row.setAssignmentId(task.getId());
        row.setUserId(userId);
        row.setStudentClass(access.assignmentClass(userId, code));
        row.setExperimentCode(code);
        row.setAttemptNo(last == null ? 1 : last.getAttemptNo() + 1);
        row.setStartedAt(now());
        row.setUpdatedAt(row.getStartedAt());
        return detail(attempts.save(row));
    }

    @Transactional
    public Summary save(Long userId, String code, String id, JsonNode body) {
        var task = writableTask(userId, code);
        var row = attempts.findByIdAndAssignmentId(id, task.getId())
                .filter(a -> id.equals(a.getId()) && userId.equals(a.getUserId()) && code.equals(a.getExperimentCode()))
                .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "找不到本次仿真"));
        var version = body.path("revision");
        if (!version.isIntegralNumber() || !version.canConvertToLong() || version.asLong() <= 0
                || version.asLong() > 9_007_199_254_740_991L || !body.path("submit").isBoolean()) {
            throw new ResponseStatusException(BAD_REQUEST, "请提供有效的保存版本和提交标记");
        }
        long revision = version.asLong();
        boolean submit = body.get("submit").asBoolean();
        JsonNode result = body.path("result");
        JsonNode state = result.path("state");
        if (!"wxz-modern-physics-v1".equals(result.path("schema").asText()) || !result.path("simulation").isBoolean()
                || !result.path("simulation").booleanValue() || !code.equals(result.path("experiment").asText())
                || !code.equals(state.path("kind").asText()) || !state.path("sessionEnded").isBoolean()
                || !id.equals(state.path("attemptId").asText())
                || (state.hasNonNull("entryAcknowledgement") && !id.equals(state.at("/entryAcknowledgement/attemptId").asText()))) {
            throw new ResponseStatusException(BAD_REQUEST, "实验或本次仿真编号不一致");
        }
        JsonNode previous = read(row.getResultJson(), JsonNode.class);
        if (revision == row.getRevision() && submit == (row.getStatus() == Status.SUBMITTED) && result.equals(previous)) {
            return summary(row.header()); // The response to a successful save was lost.
        }
        if (row.getStatus() == Status.SUBMITTED || revision <= row.getRevision()) {
            throw new ResponseStatusException(CONFLICT, "本次仿真已提交或存在新版本，请刷新后查看");
        }
        boolean ended = state.path("sessionEnded").asBoolean();
        if (submit && !ended) throw new ResponseStatusException(CONFLICT, "请先结束仿真，再提交本次记录");
        if (previous != null) {
            JsonNode old = previous.path("state");
            if ((row.getStatus() == Status.ENDED && !sameEndedMeasurements(old, state))
                    || state.path("sessionSeconds").asDouble() < old.path("sessionSeconds").asDouble()
                    || !extendsArray(old.path("events"), state.path("events"))
                    || !extendsArray(old.path("records"), state.path("records"))) {
                throw new ResponseStatusException(CONFLICT, "本次记录与已保存的操作不一致，请刷新后继续");
            }
        }
        Grade grade = scoring.evaluate(code, result);
        // Ended runs cannot add new monitoring or placement events. Preserve their original grade.
        if (row.getStatus() == Status.ENDED && previous != null && row.getGradeJson() != null) {
            var savedGrade = read(row.getGradeJson(), Grade.class);
            // Gamma already used sourceWorkflow 1 before its final reading became mandatory.
            // Identify that version from the server's rubric, never a client-supplied flag.
            if (previous.at("/state/sourceWorkflow").asInt() != 1
                    || ("gamma".equals(code) && savedGrade.rubric().stream()
                    .anyMatch(item -> "整理仪器并关机".equals(item.label())))) {
                grade = savedGrade;
            }
        }
        row.setRevision(revision);
        row.setStatus(submit ? Status.SUBMITTED : ended ? Status.ENDED : Status.ACTIVE);
        row.setGradeJson(mapper.valueToTree(grade).toString());
        row.setResultJson(result.toString());
        row.setUpdatedAt(now());
        if (submit) {
            row.setSubmittedAt(row.getUpdatedAt());
            updateBest(row, grade);
        }
        attempts.save(row);
        return summary(row.header());
    }

    public List<Summary> list(User teacher, String code, String className) {
        requirePhysicsPrelab(code);
        String scope = roster.scope(teacher, className);
        var ids = roster.students(teacher, scope).stream().map(User::getId).toList();
        if (ids.isEmpty()) return List.of();
        return attempts.findByExperimentCodeAndUserIdInOrderByStartedAtDesc(code, ids).stream()
                .filter(row -> scope.isBlank() || scope.equals(row.studentClass()))
                .map(this::summary).toList();
    }

    public Detail teacherDetail(User teacher, String id) {
        String scope = roster.scope(teacher, null);
        var row = attempts.findById(id)
                .filter(a -> scope.isBlank() || scope.equals(a.getStudentClass()))
                .filter(a -> users.findById(a.getUserId()).filter(s -> UserRole.STUDENT.equals(s.getRole()))
                        .filter(s -> scope.isBlank() || roster.member(s, scope)).isPresent())
                .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "找不到可查看的仿真记录"));
        return detail(row);
    }

    private StudentExperimentAssignment writableTask(Long userId, String code) {
        // Serialize starts, saves and submission retries for this student before reading any versions.
        users.lockById(userId).filter(u -> u.isEnabled() && UserRole.STUDENT.equals(u.getRole()))
                .orElseThrow(() -> new ResponseStatusException(FORBIDDEN, "需要有效的学生账号"));
        var task = assignment(userId, code);
        // A passed simulation can be repeated. Every attempt must still be open.
        StudentExperimentAccessService.requireOpen(task);
        return task;
    }

    private StudentExperimentAssignment assignment(Long userId, String code) {
        var task = assignments.findByUserIdAndExperimentCode(userId, code)
                .filter(a -> code.equals(a.getExperimentCode()))
                .orElseThrow(() -> new ResponseStatusException(FORBIDDEN, "该实验未分配给您"));
        requirePhysicsPrelab(code);
        return task;
    }

    private void requirePhysicsPrelab(String code) {
        if (!experiments.getByCode(code).hasPhysicsLab()) {
            throw new ResponseStatusException(BAD_REQUEST, "该实验未配置此类仿真预习");
        }
    }

    private void updateBest(PhysicsLabAttempt row, Grade grade) {
        var p = progress.lockByUserAndCode(row.getUserId(), row.getExperimentCode())
                .orElseGet(StudentExperimentProgress::new);
        boolean passed = p.physicsPrelabPassed();
        if (passed && !grade.passed()) return;
        if (passed == grade.passed() && p.getSimulationScore() != null && p.getSimulationScore() >= grade.score()) return;
        p.setUserId(row.getUserId());
        p.setExperimentCode(row.getExperimentCode());
        p.setSimulationCompleted(grade.passed());
        p.setSimulationScore(grade.score());
        // 复习不能改写已提交报告的更新时间。
        if (!p.isReportCompleted() && p.getReportSessionId() == null) p.setUpdatedAt(row.getSubmittedAt());
        progress.savePhysicsResult(p);
    }

    private static boolean sameEndedMeasurements(JsonNode previous, JsonNode next) {
        // Viewing the analysis and editing a discussion are still allowed after ending a run.
        if (!next.path("sessionEnded").asBoolean() || previous.path("records").size() != next.path("records").size()) {
            return false;
        }
        for (String field : List.of("sessionSeconds", "sessionEndedAt", "features", "plates", "calibration",
                "counts", "power", "hv", "warm", "sourceOpen", "method", "correction", "independentPlotConfirmed",
                "doseWorkflow", "sourceWorkflow", "source", "dose", "ppe", "gloves", "csTaken", "cabinetOpen")) {
            if (!previous.path(field).equals(next.path(field))) return false;
        }
        return true;
    }

    private static boolean extendsArray(JsonNode previous, JsonNode next) {
        if (!next.isArray() || previous.size() > next.size()) return false;
        for (int i = 0; i < previous.size(); i++) if (!previous.get(i).equals(next.get(i))) return false;
        return true;
    }

    private Summary summary(Header row) {
        Grade grade = row.gradeJson() == null
                ? new Grade(false, 0, 0, "gamma".equals(row.experimentCode()) ? 8 : 6, 0, 0, 0, List.of())
                : read(row.gradeJson(), Grade.class);
        boolean submitted = row.status() == Status.SUBMITTED;
        return new Summary(row.id(), row.userId(), row.studentClass(), row.experimentCode(), row.attemptNo(),
                row.revision(), row.status(), submitted && grade.passed(), submitted ? grade.score() : null,
                grade.completedSteps(), grade.totalSteps(), row.startedAt(), row.updatedAt(), row.submittedAt(),
                grade.durationSeconds(), grade.recordCount(), grade.violationCount(), grade.rubric());
    }

    private Detail detail(PhysicsLabAttempt row) {
        return new Detail(summary(row.header()), read(row.getResultJson(), JsonNode.class));
    }

    private <T> T read(String json, Class<T> type) {
        if (json == null) return null;
        try { return mapper.readValue(json, type); }
        catch (JsonProcessingException e) { throw new IllegalStateException("无法读取仿真记录", e); }
    }

    private static LocalDateTime now() {
        return LocalDateTime.now().truncatedTo(ChronoUnit.MICROS);
    }
}
