package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;

/** 实际实验室。experimentCode 仅保留为旧版本的默认实验映射。 */
@TableName("lab_rooms")
@Getter @Setter
public class LabRoom {
    @TableId(type = IdType.AUTO) private Long id;
    private String experimentCode;
    private String name;
}
