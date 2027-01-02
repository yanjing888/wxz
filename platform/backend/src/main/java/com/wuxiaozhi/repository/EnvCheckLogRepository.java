package com.wuxiaozhi.repository;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.wuxiaozhi.entity.EnvCheckLog;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.Collection;
import java.util.List;

@Mapper
public interface EnvCheckLogRepository extends BaseRepository<EnvCheckLog, Long> {
    @Select("""
            SELECT * FROM env_check_logs
            WHERE workstation_id = #{workstationId}
            ORDER BY created_at DESC LIMIT 20
            """)
    List<EnvCheckLog> findTop20ByWorkstationIdOrderByCreatedAtDesc(@Param("workstationId") Long workstationId);

    @Select("SELECT * FROM env_check_logs WHERE session_id = #{sessionId} ORDER BY created_at DESC")
    List<EnvCheckLog> findBySessionIdOrderByCreatedAtDesc(@Param("sessionId") Long sessionId);

    default List<EnvCheckLog> findBySessionIdInOrderByCreatedAtDesc(Collection<Long> sessionIds) {
        if (sessionIds == null || sessionIds.isEmpty()) return List.of();
        return selectList(Wrappers.<EnvCheckLog>lambdaQuery()
                .in(EnvCheckLog::getSessionId, sessionIds)
                .orderByDesc(EnvCheckLog::getCreatedAt));
    }
}
