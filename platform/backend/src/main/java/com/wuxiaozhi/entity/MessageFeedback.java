package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@TableName("message_feedbacks")
@Getter
@Setter
public class MessageFeedback {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long messageId;

    private Long sessionId;

    private Long userId;

    /** HELPFUL | NOT_HELPFUL */
    private String rating;

    private String experimentCode;

    private String experimentName;

    private int stepId;

    private String studentName;

    private String studentClass;

    private String userQuestion;

    private String aiReply;

    /** 学生提交时的评价：HELPFUL | NOT_HELPFUL */
    private String studentRating;

    private boolean processed = false;

    @TableField(updateStrategy = FieldStrategy.NEVER)
    private LocalDateTime createdAt = LocalDateTime.now();
}
