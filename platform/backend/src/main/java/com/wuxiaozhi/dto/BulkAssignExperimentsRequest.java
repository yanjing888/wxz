package com.wuxiaozhi.dto;

import jakarta.validation.constraints.NotEmpty;
import lombok.Data;

import java.util.ArrayList;
import java.util.List;

@Data
public class BulkAssignExperimentsRequest {
    private String className;
    private String instructions;
    private java.time.LocalDateTime startAt;
    /** 仅追加全新任务并按服务器当前时间开放，不能同时设置 startAt。 */
    private boolean openImmediately;
    private java.time.LocalDateTime reportDueAt;
    @NotEmpty
    private List<@jakarta.validation.constraints.NotNull Long> userIds = new ArrayList<>();

    private List<String> experimentCodes = new ArrayList<>();

    /** replace=覆盖分配；append=追加实验（默认 append） */
    private String mode = "append";
}
