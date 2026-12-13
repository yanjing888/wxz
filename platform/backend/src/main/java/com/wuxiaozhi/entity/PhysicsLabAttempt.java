package com.wuxiaozhi.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 一次独立仿真的全过程。提交后不可修改，重练会产生新记录。 */
@Entity
@Table(name = "physics_lab_attempts",
        uniqueConstraints = @UniqueConstraint(columnNames = {"assignmentId", "attemptNo"}),
        indexes = @Index(name = "idx_physics_lab_experiment_user", columnList = "experimentCode,userId"))
@Getter
@Setter
public class PhysicsLabAttempt {
    public enum Status { ACTIVE, ENDED, SUBMITTED }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(length = 36)
    private String id;
    @Column(nullable = false, updatable = false)
    private Long assignmentId;
    @Column(nullable = false, updatable = false)
    private Long userId;
    @Column(nullable = false, updatable = false, length = 64)
    private String studentClass;
    @Column(nullable = false, updatable = false, length = 64)
    private String experimentCode;
    @Column(nullable = false, updatable = false)
    private int attemptNo;
    @Column(nullable = false)
    private long revision;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status = Status.ACTIVE;
    @Column(nullable = false, updatable = false)
    private LocalDateTime startedAt;
    @Column(nullable = false)
    private LocalDateTime updatedAt;
    private LocalDateTime submittedAt;
    /** 后端判定的分项、分数、统计快照，保留当时的评分结果。 */
    @Column(columnDefinition = "TEXT")
    private String gradeJson;
    /** 包括事件序列及测量原始值的完整快照。 */
    @Column(columnDefinition = "LONGTEXT")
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
