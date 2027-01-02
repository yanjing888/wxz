package com.wuxiaozhi.service;

import com.wuxiaozhi.dto.CompleteReportRequest;
import com.wuxiaozhi.dto.ExperimentProgressDto;
import com.wuxiaozhi.dto.ExperimentStepProgressDto;
import com.wuxiaozhi.dto.experiment.ExperimentConfig;
import com.wuxiaozhi.entity.LabSession;
import com.wuxiaozhi.entity.StudentExperimentAssignment;
import com.wuxiaozhi.entity.StudentExperimentProgress;
import com.wuxiaozhi.repository.LabSessionRepository;
import com.wuxiaozhi.repository.SessionDataLogRepository;
import com.wuxiaozhi.repository.StudentExperimentAssignmentRepository;
import com.wuxiaozhi.repository.StudentExperimentProgressRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class StudentExperimentService {

    private static final Logger log = LoggerFactory.getLogger(StudentExperimentService.class);
    private static final List<String> STEP_KEYS = List.of("lab", "data", "report", "recap");
    private static final List<String> REPORT_SECTION_KEYS = List.of(
            "purpose", "principle", "apparatus", "procedure", "data", "results", "discussion"
    );
    private static final Map<String, String> STEP_LABELS = Map.of(
            "lab", "实验",
            "data", "数据",
            "report", "报告",
            "recap", "复盘"
    );

    private final ExperimentConfigService experimentConfigService;
    private final StudentExperimentAssignmentRepository assignmentRepository;
    private final StudentExperimentProgressRepository progressRepository;
    private final LabSessionRepository sessionRepository;
    private final SessionDataLogRepository sessionDataLogRepository;
    private final StudentExperimentAccessService accessService;
    private final ObjectMapper objectMapper;
    private final ProcessAssessmentService processAssessment;
    private final PhysicsLabService physicsLabs;

    public StudentExperimentService(ExperimentConfigService experimentConfigService,
                                    StudentExperimentAssignmentRepository assignmentRepository,
                                    StudentExperimentProgressRepository progressRepository,
                                    LabSessionRepository sessionRepository,
                                    SessionDataLogRepository sessionDataLogRepository,
                                    StudentExperimentAccessService accessService,
                                    ObjectMapper objectMapper, ProcessAssessmentService processAssessment,
                                    PhysicsLabService physicsLabs) {
        this.experimentConfigService = experimentConfigService;
        this.assignmentRepository = assignmentRepository;
        this.progressRepository = progressRepository;
        this.sessionRepository = sessionRepository;
        this.sessionDataLogRepository = sessionDataLogRepository;
        this.accessService = accessService;
        this.objectMapper = objectMapper;
        this.processAssessment = processAssessment;
        this.physicsLabs = physicsLabs;
    }

    public record Opening(String experimentCode, LocalDateTime startAt, boolean open) {}
    public record Availability(LocalDateTime serverTime, List<Opening> assignments) {}

    /** 等待开放时只查本人分配表，不反复读取报告、实操和评分。 */
    public Availability availability(Long userId) {
        var assignments = assignmentRepository.findByUserIdOrderByAssignedAtAscIdAsc(userId);
        LocalDateTime now = LocalDateTime.now();
        return new Availability(now, assignments.stream()
                .map(a -> new Opening(a.getExperimentCode(), a.getStartAt(), a.isOpenAt(now))).toList());
    }

    public List<ExperimentProgressDto> listAssignedProgress(Long userId) {
        var assignments = assignmentRepository.findByUserIdOrderByAssignedAtAscIdAsc(userId);
        if (assignments.isEmpty()) return List.of();
        var codes = assignments.stream().map(StudentExperimentAssignment::getExperimentCode).toList();
        Map<String, StudentExperimentProgress> progressByCode = new LinkedHashMap<>();
        progressRepository.findByUserIdAndExperimentCodeIn(userId, codes)
                .forEach(item -> progressByCode.put(item.getExperimentCode(), item));
        LocalDateTime now = LocalDateTime.now();
        List<ExperimentProgressDto> result = new ArrayList<>();
        for (var assignment : assignments) {
            String code = assignment.getExperimentCode();
            ExperimentConfig config = experimentConfigService.getByCode(code);
            result.add(buildProgress(userId, config, progressByCode.get(code), assignment, now));
        }
        return result;
    }

    public ExperimentProgressDto getProgress(Long userId, String experimentCode) {
        var assignment = requireAssigned(userId, experimentCode);
        ExperimentConfig config = experimentConfigService.getByCode(experimentCode);
        StudentExperimentProgress progress = progressRepository.findByUserIdAndExperimentCode(userId, experimentCode)
                .orElse(null);
        return buildProgress(userId, config, progress, assignment, LocalDateTime.now());
    }

    @Transactional
    public ExperimentProgressDto completePreLab(Long userId, String experimentCode) {
        accessService.requireCurrentIfStudent(userId, experimentCode);
        StudentExperimentProgress progress = progressRepository.findByUserIdAndExperimentCode(userId, experimentCode)
                .orElseGet(() -> newProgress(userId, experimentCode));
        progress.setPreLabCompleted(true);
        progress.setUpdatedAt(LocalDateTime.now());
        progressRepository.savePreLab(progress);
        return getProgress(userId, experimentCode);
    }

    @Transactional
    public ExperimentProgressDto completeSimulation(Long userId, String experimentCode) {
        accessService.requireCurrentIfStudent(userId, experimentCode);
        var config = experimentConfigService.getByCode(experimentCode);
        if (config.hasPhysicsLab()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "请在仿真预习中提交本次记录，由平台评分");
        }
        if (config.getSimulation() == null || config.getSimulation().getUrl() == null
                || config.getSimulation().getUrl().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "该实验尚未配置仿真预习");
        }
        if (OpticsPreparation.supports(experimentCode)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "请提交仿真预习报告，由平台复核测量结果");
        }
        StudentExperimentProgress progress = progressRepository.findByUserIdAndExperimentCode(userId, experimentCode)
                .orElseGet(() -> newProgress(userId, experimentCode));
        progress.setSimulationCompleted(true);
        progress.setUpdatedAt(LocalDateTime.now());
        progressRepository.saveSimulationCompletion(progress);
        return getProgress(userId, experimentCode);
    }

    @Transactional
    public ExperimentProgressDto completeRecap(Long userId, String experimentCode) {
        StudentExperimentAccessService.requireOpen(requireAssigned(userId, experimentCode));
        StudentExperimentProgress progress = progressRepository.findByUserIdAndExperimentCode(userId, experimentCode)
                .orElseGet(() -> newProgress(userId, experimentCode));
        progress.setRecapCompleted(true);
        progress.setUpdatedAt(LocalDateTime.now());
        progressRepository.saveRecap(progress);
        return getProgress(userId, experimentCode);
    }

    @Transactional
    public ExperimentProgressDto completeReport(Long userId, String experimentCode) {
        return completeReport(userId, experimentCode, null);
    }

    @Transactional
    public ExperimentProgressDto completeReport(Long userId, String experimentCode, CompleteReportRequest request) {
        requireAssigned(userId, experimentCode);
        LabSession reportSession=request!=null&&request.getSessionId()!=null
            ?sessionRepository.findByIdAndUserId(request.getSessionId(),userId).orElseThrow(()->new ResponseStatusException(HttpStatus.BAD_REQUEST,"报告对应的实验记录不存在"))
            :sessionRepository.findFirstByUserIdAndExperimentCodeAndStatusOrderByStartTimeDesc(userId,experimentCode,"FINISHED").orElseThrow(()->new ResponseStatusException(HttpStatus.CONFLICT,"请先结束实操，再提交实验报告"));
        if(!experimentCode.equals(reportSession.getExperimentCode())||!"FINISHED".equals(reportSession.getStatus()))throw new ResponseStatusException(HttpStatus.CONFLICT,"只能为已结束的对应实验提交报告");
        if(request==null||request.getSections()==null||!hasReportText(request.getSections()))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"请填写实验报告内容后再提交");
        StudentExperimentProgress progress = progressRepository.lockByUserAndCode(userId, experimentCode)
                .orElseGet(() -> newProgress(userId, experimentCode));
        if(progress.isReportCompleted()&&(progress.getReportFileUrl()!=null||hasReportText(readReportSections(progress))))return getProgress(userId,experimentCode);
        if(!progress.isReportCompleted()){
            progress.setGradingCompleted(false);
            progress.setTeacherScore(null);
            progress.setTeacherComment(null);
            progress.setGradingAt(null);
        }
        progress.setReportCompleted(true);
        progress.setReportSubmittedAt(LocalDateTime.now());
        progress.setReportSessionId(reportSession.getId());
        if (request != null) {
            if (request.getSessionId() != null) {
                progress.setReportSessionId(request.getSessionId());
            }
            writeReportSections(progress, request.getSections());
        }
        progress.setUpdatedAt(LocalDateTime.now());
        progressRepository.submitReport(progress);
        return getProgress(userId, experimentCode);
    }

    /** 保存报告正文，不改变「是否已提交」标记。导出 Word 或补传草稿时使用。 */
    @Transactional
    public void saveReportBody(Long userId, String experimentCode, Long sessionId, Map<String, String> sections) {
        if (userId == null || experimentCode == null || experimentCode.isBlank()) {
            return;
        }
        if (sections == null || sections.isEmpty() || !hasReportText(sections)) {
            return;
        }
        StudentExperimentProgress progress = progressRepository.findByUserIdAndExperimentCode(userId, experimentCode)
                .orElseGet(() -> newProgress(userId, experimentCode));
        if(progress.isReportCompleted())return;
        if (sessionId != null) {
            progress.setReportSessionId(sessionId);
        }
        writeReportSections(progress, sections);
        progress.setUpdatedAt(LocalDateTime.now());
        progressRepository.saveDraft(progress);
    }

    @Transactional
    public ExperimentProgressDto saveDraft(Long userId,String code,CompleteReportRequest request) {
        requireAssigned(userId,code);
        if(request==null||request.getSessionId()==null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"缺少报告对应的实验记录");
        var session=sessionRepository.findByIdAndUserId(request.getSessionId(),userId).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"实验记录不存在"));
        if(!code.equals(session.getExperimentCode())||!"FINISHED".equals(session.getStatus()))throw new ResponseStatusException(HttpStatus.CONFLICT,"请先结束对应实验后保存报告");
        var progress=progressRepository.findByUserIdAndExperimentCode(userId,code).orElseGet(()->newProgress(userId,code));
        if(progress.isReportCompleted())throw new ResponseStatusException(HttpStatus.CONFLICT,"报告已提交，不能覆盖已提交正文");
        progress.setReportSessionId(session.getId());writeReportSections(progress,request.getSections());progress.setUpdatedAt(LocalDateTime.now());progressRepository.saveDraft(progress);
        return getProgress(userId,code);
    }

    public static Map<String, String> sectionsFromDocxItems(List<Map<String, String>> items) {
        Map<String, String> map = new LinkedHashMap<>();
        if (items == null) {
            return map;
        }
        for (int i = 0; i < REPORT_SECTION_KEYS.size(); i++) {
            String html = "";
            if (i < items.size() && items.get(i) != null) {
                Map<String, String> item = items.get(i);
                html = firstNonBlank(item.get("contentHtml"), item.get("content"));
            }
            map.put(REPORT_SECTION_KEYS.get(i), html);
        }
        return map;
    }

    public void markRecapCompleted(Long userId, String experimentCode) {
        completeRecap(userId, experimentCode);
    }

    private ExperimentProgressDto buildProgress(Long userId, ExperimentConfig config,
                                                StudentExperimentProgress progress,
                                                StudentExperimentAssignment assignment, LocalDateTime now) {
        String code = config.getCode();
        boolean open = assignment.isOpenAt(now);
        ExperimentProgressDto dto = new ExperimentProgressDto();
        dto.setStartAt(assignment.getStartAt());
        dto.setServerTime(now);
        dto.setClassName(assignment.getClassName() != null && !assignment.getClassName().isBlank()
                ? assignment.getClassName() : accessService.assignmentClass(userId, code));
        dto.setInstructions(assignment.getInstructions());
        dto.setReportDueAt(assignment.getReportDueAt());
        dto.setAssignedAt(assignment.getAssignedAt());
        dto.setExperimentCode(code);
        dto.setExperimentName(config.getName());
        var simulation = config.getSimulation();
        boolean simulationRequired = simulation != null && Boolean.TRUE.equals(simulation.getRequired())
                && simulation.getUrl() != null && !simulation.getUrl().isBlank();
        dto.setSimulationRequired(simulationRequired);
        dto.setSimulationUrl(simulationRequired ? simulation.getUrl().trim() : null);
        dto.setPhysicsLab(config.hasPhysicsLab());
        if (config.hasPhysicsLab()) {
            dto.setSimulationScore(progress == null ? null : progress.getSimulationScore());
            physicsLabs.latest(assignment.getId()).ifPresent(a ->
                    dto.setLatestSimulation(new ExperimentProgressDto.AttemptProgress(
                            a.attemptNo(), a.status().name(), a.completedSteps(), a.totalSteps())));
        }
        boolean reportDone = progress != null && progress.isReportCompleted();
        boolean recapDone = progress != null && progress.isRecapCompleted();
        boolean dataEnabled = config.getDataCollection() != null && config.getDataCollection().isEnabled();

        LabSession active = sessionRepository
                .findFirstByUserIdAndExperimentCodeAndStatusOrderByStartTimeDesc(userId, code, "ACTIVE")
                .orElse(null);
        LabSession finished = sessionRepository
                .findFirstByUserIdAndExperimentCodeAndStatusOrderByStartTimeDesc(userId, code, "FINISHED")
                .orElse(null);
        if(progress!=null&&progress.getReportSessionId()!=null){
            var reportSource=sessionRepository.findByIdAndUserId(progress.getReportSessionId(),userId).orElse(null);
            if(reportSource!=null&&code.equals(reportSource.getExperimentCode())&&"FINISHED".equals(reportSource.getStatus()))finished=reportSource;
        }
        boolean labDone = finished != null;
        Long dataSessionId = finished != null ? finished.getId() : (active != null ? active.getId() : null);
        boolean dataSubmitted = dataSessionId != null
                && !sessionDataLogRepository.findOfficialBySessionIdOrderByCreatedAtAsc(dataSessionId).isEmpty();

        Map<String, String> statuses = new LinkedHashMap<>();
        if (labDone) {
            statuses.put("lab", "done");
        } else if (active != null) {
            statuses.put("lab", "in_progress");
        } else {
            statuses.put("lab", open ? "available" : "pending");
        }
        if (!dataEnabled) {
            statuses.put("data", "done");
        } else if (dataSubmitted) {
            statuses.put("data", "done");
        } else {
            statuses.put("data", "available");
        }
        statuses.put("report", reportDone ? "done" : "available");
        statuses.put("recap", recapDone ? "done" : "available");

        if (!open && !labDone) statuses.replaceAll((key, state) -> "available".equals(state) ? "pending" : state);

        String currentStep = resolveCurrentStep(labDone, dataEnabled, dataSubmitted, reportDone, recapDone);

        if (finished != null) dto.setClassName(ClassRosterService.classKey(finished.getStudentClass()));
        dto.setCurrentTask(open && !labDone);
        dto.setTaskState(labDone?(reportDone?(progress!=null&&Boolean.TRUE.equals(progress.getGradingCompleted())?"GRADED":"SUBMITTED"):"REPORT_PENDING"):(open?"CURRENT":"SCHEDULED"));
        if(progress!=null){dto.setTeacherScore(progress.teacherScoreAsPercent());dto.setTeacherComment(progress.getTeacherComment());dto.setGradingCompleted(Boolean.TRUE.equals(progress.getGradingCompleted()));dto.setReportUpdatedAt(progress.getUpdatedAt());}
        dto.setCurrentStep(currentStep);
        dto.setActiveSessionId(active != null ? active.getId() : null);
        dto.setFinishedSessionId(finished != null ? finished.getId() : null);
        dto.setDataCollectionEnabled(dataEnabled);
        dto.setDataSubmitted(dataSubmitted);
        dto.setPreLabCompleted(progress != null && progress.isPreLabCompleted());
        dto.setSimulationCompleted(progress != null && progress.isSimulationCompleted());
        dto.setSimulationPassed(dto.isSimulationCompleted());
        dto.setLabCompleted(labDone);
        dto.setReportCompleted(reportDone);
        if (progress != null) {
            dto.setReportSubmittedAt(progress.getReportSubmittedAt());
            dto.setReportFileName(progress.getReportFileName());
            dto.setReportFileType(progress.getReportFileType());
            dto.setReportFileSize(progress.getReportFileSize());
        }
        dto.setRecapCompleted(recapDone);
        dto.setReportSections(readReportSections(progress));
        dto.setSteps(buildSteps(statuses));
        LabSession processSession = finished != null ? finished : active;
        if (processSession != null) {
            var assessment = processAssessment.summary(processSession);
            dto.setProcessAssessment(assessment);
            dto.setProcessScoreWeight(processAssessment.processWeight(code));
            dto.setOverallScore(processAssessment.overallScore(assessment,
                    progress != null && Boolean.TRUE.equals(progress.getGradingCompleted()) ? progress.teacherScoreAsPercent() : null, code));
        }
        return dto;
    }

    private Map<String, String> readReportSections(StudentExperimentProgress progress) {
        if (progress == null || progress.getReportSectionsJson() == null || progress.getReportSectionsJson().isBlank()) {
            return Map.of();
        }
        try {
            Map<?, ?> raw = objectMapper.readValue(progress.getReportSectionsJson(), Map.class);
            Map<String, String> sections = new LinkedHashMap<>();
            raw.forEach((k, v) -> {
                if (k != null && v != null) {
                    sections.put(String.valueOf(k), String.valueOf(v));
                }
            });
            return sections;
        } catch (Exception e) {
            return Map.of();
        }
    }

    private void writeReportSections(StudentExperimentProgress progress, Map<String, String> sections) {
        if (sections == null || sections.isEmpty()) {
            return;
        }
        try {
            progress.setReportSectionsJson(objectMapper.writeValueAsString(sections));
        } catch (Exception e) {
            log.warn("保存报告正文失败 userId={} experiment={}", progress.getUserId(), progress.getExperimentCode(), e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "报告正文保存失败");
        }
    }

    private static boolean hasReportText(Map<String, String> sections) {
        return sections.values().stream().anyMatch(v -> v != null && !v.replaceAll("<[^>]+>", " ").isBlank());
    }

    private static String firstNonBlank(String a, String b) {
        if (a != null && !a.isBlank()) {
            return a;
        }
        return b != null ? b : "";
    }

    private String resolveCurrentStep(boolean labDone, boolean dataEnabled, boolean dataSubmitted,
                                      boolean reportDone, boolean recapDone) {
        if (!labDone) return "lab";
        if (dataEnabled && !dataSubmitted) return "data";
        if (!reportDone) return "report";
        if (!recapDone) return "recap";
        return "done";
    }

    private List<ExperimentStepProgressDto> buildSteps(Map<String, String> statuses) {
        List<ExperimentStepProgressDto> steps = new ArrayList<>();
        for (String key : STEP_KEYS) {
            if (!statuses.containsKey(key)) {
                continue;
            }
            ExperimentStepProgressDto step = new ExperimentStepProgressDto();
            step.setKey(key);
            step.setLabel(STEP_LABELS.get(key));
            step.setStatus(statuses.get(key));
            steps.add(step);
        }
        return steps;
    }

    private StudentExperimentProgress newProgress(Long userId, String experimentCode) {
        StudentExperimentProgress progress = new StudentExperimentProgress();
        progress.setUserId(userId);
        progress.setExperimentCode(experimentCode);
        progress.setPreLabCompleted(false);
        progress.setSimulationCompleted(false);
        progress.setReportCompleted(false);
        progress.setRecapCompleted(false);
        return progress;
    }

    private StudentExperimentAssignment requireAssigned(Long userId, String experimentCode) {
        return assignmentRepository.findByUserIdAndExperimentCode(userId, experimentCode)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "该实验未分配给您，请联系教师"));
    }
}
