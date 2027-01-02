package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;

@TableName("teacher_experiment_contexts")
@Getter
@Setter
public class TeacherExperimentContext {
    @TableId(type = IdType.AUTO) private Long id;
    private Long teacherId;
    private String experimentCode;
    private String className;
}
