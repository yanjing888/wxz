package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@TableName("student_experiment_progress")
@Getter
@Setter
public class StudentExperimentProgress {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long userId;

    private String experimentCode;

    private boolean preLabCompleted;

    /** 虚拟仿真预习已完成 */
    private boolean simulationCompleted;

    /** 三维仿真预习优先取已通过的最高分；未提交时为空。 */
    private Integer simulationScore;

    public boolean physicsPrelabPassed() {
        return simulationCompleted && simulationScore != null;
    }

    /** 最新一次已提交的仿真预习结果；旧记录为空，不据完成标记推算成绩。 */
    private String simulationResultJson;

    private boolean reportCompleted;

    private boolean recapCompleted;

    /** 学生提交的实验报告正文（JSON：sectionKey -> html/text） */
    private String reportSectionsJson;

    private Long reportSessionId;
    private LocalDateTime reportSubmittedAt;
    private String reportFileUrl;
    private String reportFileName;
    private String reportFileType;
    private Long reportFileSize;

    /** AI 预评原始分；对应分值上限记录于 aiReviewScoreMax。 */
    private Double aiReviewScore;

    /** 旧记录默认10分，新Workflow预评使用100分。 */
    private Double aiReviewScoreMax = 10.0;

    private String aiReviewComment;

    private String aiReviewJson;

    /** 教师确认原始分；对应分值上限记录于 teacherScoreMax。 */
    private Double teacherScore;

    private Double teacherScoreMax = 10.0;

    private String teacherComment;

    private Boolean gradingCompleted = Boolean.FALSE;

    private LocalDateTime gradingAt;

    private LocalDateTime updatedAt = LocalDateTime.now();

    public Double aiReviewScoreAsPercent() { return percent(aiReviewScore, aiReviewScoreMax); }
    public Double teacherScoreAsPercent() { return percent(teacherScore, teacherScoreMax); }
    private static Double percent(Double score, Double maximum) {
        if (score == null) return null;
        double scale = maximum == null ? 10.0 : maximum;
        if (!Double.isFinite(score) || !Double.isFinite(scale) || scale <= 0) return null;
        return Math.round(score / scale * 1000.0) / 10.0;
    }
}
