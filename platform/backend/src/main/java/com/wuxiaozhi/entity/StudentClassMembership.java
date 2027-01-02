package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

/** 教学班成员关系；不通过修改账号的行政班来移动历史记录。 */
@TableName("student_class_memberships")
@Getter
@Setter
public class StudentClassMembership {
    @TableId(type = IdType.AUTO) private Long id;
    private Long userId;
    private String className;
    private Long addedByUserId;
    private LocalDateTime addedAt=LocalDateTime.now();
}
