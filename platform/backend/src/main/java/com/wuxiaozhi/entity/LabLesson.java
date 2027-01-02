package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@TableName("lab_lessons")
@Getter @Setter
public class LabLesson {
    @TableId(type = IdType.AUTO) private Long id;
    private Long roomId;
    private Long teacherId;
    private String experimentCode;
    private String className;
    private String status="ACTIVE";
    private LocalDateTime startedAt=LocalDateTime.now();
    private LocalDateTime endedAt;
}
