package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@TableName("lab_sessions")
@Getter
@Setter
public class LabSession {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long userId;

    private String experimentCode;

    private String experimentName;

    private String studentClass;

    private String studentName;

    private int activeStep = 1;

    private int helpCount = 0;
    private int errorPointCount = 0;
    private int tutViewCount = 0;
    @TableField("labl3count")
    private int labL3Count = 0;

    private String status = "ACTIVE";

    @TableField(updateStrategy = FieldStrategy.NEVER)
    private LocalDateTime startTime = LocalDateTime.now();

    private LocalDateTime endTime;

    /** 学生端是否已开启监控页摄像头预览（供教师端卡片显示） */
    private boolean cameraActive = false;

    private LocalDateTime cameraActiveAt;

    /** 是否开启自动安全巡检（教师端/学生端均可控制，持久化到会话） */
    private boolean envCheckEnabled = false;

    /** 从实验台「最近对话」列表归档隐藏，数据仍保留 */
    private boolean historyArchived = false;

    @TableField(exist = false)
    private String historyTitle;
}
