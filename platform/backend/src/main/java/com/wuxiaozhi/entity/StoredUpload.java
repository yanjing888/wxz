package com.wuxiaozhi.entity;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

/** Binary uploads travel with the MySQL backup; URLs remain /uploads/{filename}. */
@TableName("stored_uploads")
@Getter
@Setter
public class StoredUpload {
    @TableId(type = IdType.INPUT)
    private String filename;

    private String contentType;

    private long sizeBytes;

    private byte[] data;

    @TableField(updateStrategy = FieldStrategy.NEVER)
    private LocalDateTime createdAt = LocalDateTime.now();
}
