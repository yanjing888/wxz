package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@TableName("env_check_logs")
@Getter
@Setter
public class EnvCheckLog {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long sessionId;

    private String level;

    private String summary;

    private String suggestion;

    private String snapshotUrl;

    private Long workstationUseId;
    private Long workstationId;
    private Long lessonId;
    private String cameraCode;
    private LocalDateTime capturedAt;

    @TableField(updateStrategy = FieldStrategy.NEVER)
    private LocalDateTime createdAt = LocalDateTime.now();
}
