package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@TableName("expert_conversation_links")
@Getter
@Setter
public class ExpertConversation {
    @TableId(type = IdType.INPUT)
    private String id;
    private Long userId;
    private String expertId;
    private String title;
    private String mode;
    private String threadId;
    /** Null for legacy and general conversations. Never infer a lab from the last active tab. */
    private Long labSessionId;
    /** Non-lab conversations bind once to a course or a particular simulation attempt. */
    private String studyScope;
    /** Soft archive of this student's thread link. The experiment and Octop messages stay intact. */
    private LocalDateTime archivedAt;
    private LocalDateTime updatedAt = LocalDateTime.now();
}
