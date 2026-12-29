package com.wuxiaozhi.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@Entity
@Table(name = "expert_conversation_links")
@Getter
@Setter
public class ExpertConversation {
    @Id
    @Column(length = 36)
    private String id;
    @Column(nullable = false)
    private Long userId;
    @Column(nullable = false, length = 128)
    private String expertId;
    private String title;
    private String mode;
    private String threadId;
    /** Null for legacy and general conversations. Never infer a lab from the last active tab. */
    private Long labSessionId;
    /** Non-lab conversations bind once to a course or a particular simulation attempt. */
    @Column(length = 180)
    private String studyScope;
    /** Soft archive of this student's thread link. The experiment and Octop messages stay intact. */
    private LocalDateTime archivedAt;
    private LocalDateTime updatedAt = LocalDateTime.now();
}
