package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@TableName("learning_reflections")
@Getter @Setter
public class LearningReflection {
    @TableId(type = IdType.AUTO) private Long id;
    private Long userId;
    private String experimentCode;
    private String content;
    private String feedbackRevision;
    private LocalDateTime submittedAt=LocalDateTime.now();
}
