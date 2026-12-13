package com.wuxiaozhi.dto;

import lombok.Data;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Data
public class ExperimentProgressDto {
    private String experimentCode;
    private String experimentName;
    private String className;
    private String instructions;
    private java.time.LocalDateTime reportDueAt;
    private java.time.LocalDateTime assignedAt;
    private boolean currentTask;
    /** CURRENT | QUEUED | REPORT_PENDING | SUBMITTED | GRADED | SIMULATION_PASSED */
    private String taskState;
    private Double teacherScore;
    private Map<String, Object> processAssessment;
    private Double processScoreWeight;
    private Double overallScore;
    private String teacherComment;
    private boolean gradingCompleted;
    private java.time.LocalDateTime reportUpdatedAt;
    private String currentStep;
    private Long activeSessionId;
    private Long finishedSessionId;
    private boolean dataCollectionEnabled;
    private boolean dataSubmitted;
    /** 进门就绪：预习自测通过或已标记预习完成 */
    private boolean preLabCompleted;
    /** 虚拟仿真预习已完成 */
    private boolean simulationCompleted;
    private boolean simulationOnly;
    private boolean simulationPassed;
    private Integer simulationScore;
    public record AttemptProgress(int attemptNo, String status, int completedSteps, int totalSteps) {}
    private AttemptProgress latestSimulation;
    /** 该实验是否配置为必须完成仿真后才能进实验台 */
    private boolean simulationRequired;
    /** 仿真页面 URL（相对前端 public 根路径） */
    private String simulationUrl;
    /** 已点击「结束实验」，实验台仅可查看历史对话 */
    private boolean labCompleted;
    private boolean reportCompleted;
    private java.time.LocalDateTime reportSubmittedAt;
    private String reportFileName;
    private String reportFileType;
    private Long reportFileSize;
    private boolean recapCompleted;
    private Map<String, String> reportSections = new LinkedHashMap<>();
    private List<ExperimentStepProgressDto> steps = new ArrayList<>();
}
