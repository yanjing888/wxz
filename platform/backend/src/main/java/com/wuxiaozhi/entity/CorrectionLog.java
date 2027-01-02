package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@TableName("correction_logs")
@Getter
@Setter
public class CorrectionLog {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long sessionId;

    private int stepId;

    private String stepTitle;

    private String errorType;

    private String detail;

    private String feedback;

    private String marksJson;

    private String imageUrl;

    @TableField(updateStrategy = FieldStrategy.NEVER)
    private LocalDateTime createdAt = LocalDateTime.now();
}
