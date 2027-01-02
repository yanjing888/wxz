package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@TableName("session_data_logs")
@Getter
@Setter
public class SessionDataLog {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long sessionId;

    private int stepId;

    private String stepTitle;

    private String valuesJson;

    private String validationJson;

    private String feedback;

    /** true/null: official experiment data; false: process check only, excluded from reports. */
    private Boolean officialData = true;

    @TableField(updateStrategy = FieldStrategy.NEVER)
    private LocalDateTime createdAt = LocalDateTime.now();
}
