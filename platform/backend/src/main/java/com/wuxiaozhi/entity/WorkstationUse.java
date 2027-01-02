package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

/** 入座时保存身份和设备快照，历史记录不借用当前摄像头/当前学生。 */
@TableName("workstation_uses")
@Getter
@Setter
public class WorkstationUse {
    @TableId(type = IdType.AUTO) private Long id;
    private Long stationId;
    private Long lessonId;
    private Long userId;
    private Long sessionId;
    private String studentName;
    private String className;
    private String cameraCode;
    private LocalDateTime joinedAt=LocalDateTime.now();
    private LocalDateTime endedAt;
    private String endReason;
}
