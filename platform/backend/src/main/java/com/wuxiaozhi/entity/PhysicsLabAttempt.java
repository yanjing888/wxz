package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 一次独立仿真的全过程。提交后不可修改，重练会产生新记录。 */
@TableName("physics_lab_attempts")
@Getter
@Setter
public class PhysicsLabAttempt {
    public enum Status { ACTIVE, ENDED, SUBMITTED }

    @TableId(type = IdType.ASSIGN_UUID)
    private String id;
    @TableField(updateStrategy = FieldStrategy.NEVER)
    private Long assignmentId;
    @TableField(updateStrategy = FieldStrategy.NEVER)
    private Long userId;
    @TableField(updateStrategy = FieldStrategy.NEVER)
    private String studentClass;
    @TableField(updateStrategy = FieldStrategy.NEVER)
    private String experimentCode;
    @TableField(updateStrategy = FieldStrategy.NEVER)
    private int attemptNo;
    private long revision;
    private Status status = Status.ACTIVE;
    @TableField(updateStrategy = FieldStrategy.NEVER)
    private LocalDateTime startedAt;
    private LocalDateTime updatedAt;
    private LocalDateTime submittedAt;
    /** 后端判定的分项、分数、统计快照，保留当时的评分结果。 */
    private String gradeJson;
    /** 包括事件序列及测量原始值的完整快照。 */
    private String resultJson;

    // List queries project these fields only. A class history can contain many large spectra.
    public record Header(String id, Long userId, String studentClass, String experimentCode, int attemptNo,
                         long revision, Status status, LocalDateTime startedAt, LocalDateTime updatedAt,
                         LocalDateTime submittedAt, String gradeJson) {}

    public Header header() {
        return new Header(id, userId, studentClass, experimentCode, attemptNo, revision, status,
                startedAt, updatedAt, submittedAt, gradeJson);
    }
}
