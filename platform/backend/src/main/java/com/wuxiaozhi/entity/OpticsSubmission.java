package com.wuxiaozhi.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

/** Immutable previous submissions. The current one stays on StudentExperimentProgress. */
@Entity
@Getter
@Setter
@Table(name="optics_submissions", uniqueConstraints=@UniqueConstraint(
        columnNames={"user_id","experiment_code","revision"}))
public class OpticsSubmission {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @Column(name="user_id", nullable=false)
    private Long userId;
    @Column(name="experiment_code", nullable=false, length=64)
    private String experimentCode;
    @Column(nullable=false)
    private long revision;
    @Column(nullable=false)
    private String studentClass;
    private Integer totalScore;
    private boolean passed;
    private String syncedAt;
    @Column(nullable=false, columnDefinition="LONGTEXT")
    private String reportJson;
}
