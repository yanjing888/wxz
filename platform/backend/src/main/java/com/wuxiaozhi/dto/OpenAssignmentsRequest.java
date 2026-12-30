package com.wuxiaozhi.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record OpenAssignmentsRequest(@NotBlank String className,
                                     @NotEmpty List<@NotNull Long> userIds,
                                     @NotBlank String experimentCode) {}
