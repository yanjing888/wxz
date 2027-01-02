package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.CorrectionLog;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface CorrectionLogRepository extends BaseRepository<CorrectionLog, Long> {
    @Select("SELECT * FROM correction_logs WHERE session_id = #{sessionId} ORDER BY created_at")
    List<CorrectionLog> findBySessionIdOrderByCreatedAtAsc(@Param("sessionId") Long sessionId);
}
