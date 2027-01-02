package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;

/** Immutable previous submissions. The current one stays on StudentExperimentProgress. */
@TableName("optics_submissions")
@Getter
@Setter
public class OpticsSubmission {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long userId;
    private String experimentCode;
    private long revision;
    private String studentClass;
    private Integer totalScore;
    private boolean passed;
    private String syncedAt;
    private String reportJson;
}
