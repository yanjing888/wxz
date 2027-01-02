package com.wuxiaozhi.repository;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.wuxiaozhi.entity.SessionDataLog;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Mapper
public interface SessionDataLogRepository extends BaseRepository<SessionDataLog, Long> {
    default List<SessionDataLog> findBySessionIdIn(Collection<Long> sessionIds) {
        if (sessionIds == null || sessionIds.isEmpty()) return List.of();
        return selectList(Wrappers.<SessionDataLog>lambdaQuery()
                .in(SessionDataLog::getSessionId, sessionIds));
    }

    @Select("SELECT * FROM session_data_logs WHERE session_id = #{sessionId} ORDER BY created_at")
    List<SessionDataLog> findBySessionIdOrderByCreatedAtAsc(@Param("sessionId") Long sessionId);

    @Select("""
            SELECT * FROM session_data_logs
            WHERE session_id = #{sessionId} AND (official_data IS NULL OR official_data = TRUE)
            ORDER BY created_at
            """)
    List<SessionDataLog> findOfficialBySessionIdOrderByCreatedAtAsc(@Param("sessionId") Long sessionId);

    @Select("""
            SELECT * FROM session_data_logs
            WHERE session_id = #{sessionId} AND step_id = #{stepId}
            ORDER BY created_at DESC LIMIT 1
            """)
    Optional<SessionDataLog> findFirstBySessionIdAndStepIdOrderByCreatedAtDesc(
            @Param("sessionId") Long sessionId,
            @Param("stepId") int stepId);
}
