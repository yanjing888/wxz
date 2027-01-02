package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.AdminAuditLog;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface AdminAuditLogRepository extends BaseRepository<AdminAuditLog, Long> {
    @Select("SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 100")
    List<AdminAuditLog> findTop100ByOrderByCreatedAtDesc();
}
