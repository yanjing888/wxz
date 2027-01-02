package com.wuxiaozhi.entity;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;
@TableName("admin_audit_logs")
@Getter @Setter
public class AdminAuditLog {
    @TableId(type = IdType.AUTO) private Long id;
    private Long actorId;
    private String action;
    private Long targetUserId;
    private String summary;
    private LocalDateTime createdAt=LocalDateTime.now();
}
