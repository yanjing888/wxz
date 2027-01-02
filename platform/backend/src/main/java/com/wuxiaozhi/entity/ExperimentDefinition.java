package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.Version;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@TableName("experiment_definitions")
@Getter @Setter
public class ExperimentDefinition {
    @TableId(type = IdType.INPUT) private String code;
    @Version private Long version;
    private String contentJson;
    private LocalDateTime updatedAt;
    private Long updatedBy;
}
