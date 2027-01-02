package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

/** Current seating labels, independent of experiment sessions and camera configuration. */
@TableName("workstation_bindings")
@Getter
@Setter
public class WorkstationBinding {
    @TableId(type = IdType.AUTO) private Long id;
    private Long roomId;
    private Long stationId;
    private Long userId;
    private String className;
    private Long teacherId;
    private LocalDateTime updatedAt=LocalDateTime.now();
}
