package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.AiMessage;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface AiMessageRepository extends BaseRepository<AiMessage, Long> {
    @Select("SELECT * FROM ai_messages WHERE conversation_id = #{conversationId} ORDER BY created_at")
    List<AiMessage> findByConversationIdOrderByCreatedAtAsc(@Param("conversationId") Long conversationId);

    @Select("SELECT EXISTS(SELECT 1 FROM ai_messages WHERE conversation_id = #{conversationId})")
    boolean existsByConversationId(@Param("conversationId") Long conversationId);

    @Delete("DELETE FROM ai_messages WHERE conversation_id = #{conversationId}")
    void deleteByConversationId(@Param("conversationId") Long conversationId);
}
