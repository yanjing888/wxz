package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@TableName("lab_workstations")
@Getter @Setter
public class LabWorkstation {
    @TableId(type = IdType.AUTO) private Long id;
    private Long roomId;
    private String code;
    private String name;
    private int capacity=1;
    private boolean enabled=true;
    private String cameraCode;
    private String streamHash;
    private String cameraType="NETWORK";
    private String streamUrl;
    private String snapshotUrl;
    private String cameraUsername;
    private String cameraPassword;
    private String terminalHash;
    private String pairHash;
    private LocalDateTime pairExpiresAt;
    private LocalDateTime pairedAt;
    private LocalDateTime terminalSeenAt;
    private String groupCodeHash;
    private LocalDateTime groupCodeExpiresAt;
    private Long groupLessonId;
    private String publisherHash;
    private boolean inspectionEnabled=false;
    private LocalDateTime lastInspectionAt;
    private String inspectionError;
}
