package com.wuxiaozhi.dto;

import lombok.Data;

@Data
public class AiConversationItemDto {
    private Long id;
    private String toolCode;
    private String title;
    private boolean archived;
}
