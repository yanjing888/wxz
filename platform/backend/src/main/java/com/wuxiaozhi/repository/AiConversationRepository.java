package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.AiConversation;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Optional;

@Mapper
public interface AiConversationRepository extends BaseRepository<AiConversation, Long> {
    @Select("""
            SELECT * FROM ai_conversations
            WHERE user_id = #{userId} AND tool_code = #{toolCode}
            ORDER BY updated_at DESC
            """)
    List<AiConversation> findByUserIdAndToolCodeOrderByUpdatedAtDesc(
            @Param("userId") Long userId,
            @Param("toolCode") String toolCode);

    @Select("SELECT * FROM ai_conversations WHERE id = #{id} AND user_id = #{userId}")
    Optional<AiConversation> findByIdAndUserId(@Param("id") Long id, @Param("userId") Long userId);

    @Select("SELECT * FROM ai_conversations WHERE id = #{id} AND user_id = #{userId} FOR UPDATE")
    Optional<AiConversation> findForUpdateByIdAndUserId(@Param("id") Long id, @Param("userId") Long userId);
}
