package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.ChatMessage;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Optional;

@Mapper
public interface ChatMessageRepository extends BaseRepository<ChatMessage, Long> {
    @Select("SELECT * FROM chat_messages WHERE session_id = #{sessionId} ORDER BY created_at")
    List<ChatMessage> findBySessionIdOrderByCreatedAtAsc(@Param("sessionId") Long sessionId);

    @Select("""
            SELECT * FROM chat_messages
            WHERE session_id = #{sessionId} AND `role` = #{role}
            ORDER BY created_at LIMIT 3
            """)
    List<ChatMessage> findTop3BySessionIdAndRoleOrderByCreatedAtAsc(
            @Param("sessionId") Long sessionId,
            @Param("role") String role);

    @Select("""
            SELECT * FROM chat_messages
            WHERE session_id = #{sessionId} AND `role` = #{role}
            ORDER BY created_at DESC LIMIT 1
            """)
    Optional<ChatMessage> findFirstBySessionIdAndRoleOrderByCreatedAtDesc(
            @Param("sessionId") Long sessionId,
            @Param("role") String role);
}
