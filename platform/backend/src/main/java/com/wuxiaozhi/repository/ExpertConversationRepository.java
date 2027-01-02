package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.ExpertConversation;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface ExpertConversationRepository extends BaseRepository<ExpertConversation, String> {
    // Personal conversations have a NULL session ID. MySQL <=> also matches NULL to NULL.
    @Select("""
            SELECT * FROM expert_conversation_links
            WHERE user_id = #{userId} AND expert_id = #{expertId} AND lab_session_id <=> #{labSessionId}
            ORDER BY updated_at DESC
            """)
    List<ExpertConversation> findByUserIdAndExpertIdAndLabSessionIdOrderByUpdatedAtDesc(
            @Param("userId") Long userId,
            @Param("expertId") String expertId,
            @Param("labSessionId") Long labSessionId);

    // Archiving a lab session does not hide the expert's separate conversation history.
    @Select("""
            SELECT c.* FROM expert_conversation_links c
            WHERE c.user_id = #{userId} AND c.expert_id = #{expertId}
              AND c.lab_session_id IN (
                  SELECT s.id FROM lab_sessions s
                  WHERE s.user_id = #{userId} AND s.experiment_code = #{experimentCode}
              )
            ORDER BY c.updated_at DESC, c.id
            """)
    List<ExpertConversation> findForExperiment(
            @Param("userId") long userId,
            @Param("expertId") String expertId,
            @Param("experimentCode") String experimentCode);
}
