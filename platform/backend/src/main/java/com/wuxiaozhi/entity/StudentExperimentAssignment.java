package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@TableName("student_experiment_assignments")
@Getter
@Setter
public class StudentExperimentAssignment {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long userId;

    private String experimentCode;

    private Long assignedByUserId;

    /** 分配时的教学班快照，避免学生加入其他班级后报告串班。 */
    private String className;

    private String instructions;

    /** 服务器本地时间。提前开放时记录实际开放时间。 */
    private LocalDateTime startAt;

    /** 升级前的记录为 null，保留其访问权限。新分配未排期时必须经教师开放。 */
    private Boolean waitForTeacher = true;

    /** 仅教师排期时联动更新两个字段。数据库映射应原样读取旧任务的空标记。 */
    public void scheduleStart(LocalDateTime startAt) {
        this.startAt = startAt;
        this.waitForTeacher = startAt == null;
    }

    public boolean isOpenAt(LocalDateTime now) {
        return startAt == null ? !Boolean.TRUE.equals(waitForTeacher) : !startAt.isAfter(now);
    }

    private LocalDateTime reportDueAt;

    @TableField(updateStrategy = FieldStrategy.NEVER)
    private LocalDateTime assignedAt = LocalDateTime.now();
}
