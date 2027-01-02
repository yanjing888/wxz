package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.Version;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

/** Progress belongs to an experiment, so opening another conversation cannot reset it. */
@TableName("step_assessments")
@Getter
@Setter
public class StepAssessment {
    @TableId(type = IdType.AUTO)
    private Long id;
    @Version private Long version;
    private Long userId;
    private String experimentCode;
    private int stepId;
    private Long sessionId;
    private String status = "PENDING";
    private Double score;
    private String comment;
    private String studentNote;
    private Long teacherId;
    private String teacherName;
    private LocalDateTime submittedAt;
    private LocalDateTime reviewedAt;
    private String evidenceJson;
    private String historyJson = "[]";
    private String checkedCriteriaJson;
}
