package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 学生在实验全过程中产生或上传的文件（原始数据表、装置照片、图表、报告等） */
@TableName("student_file")
@Getter
@Setter
public class StudentFile {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long userId;

    private String experimentCode = "";

    private String experimentName = "";

    /** raw_data | photo | chart | prep | report | other */
    private String category = "other";

    /** 阶段：prepare | lab | data | report */
    private String stage = "lab";

    private String fileName = "";

    private String url = "";

    private String contentType = "";

    private long sizeBytes;

    private Long sessionId;

    private String note = "";

    private LocalDateTime createdAt = LocalDateTime.now();
}
