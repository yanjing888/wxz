package com.wuxiaozhi.repository;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.wuxiaozhi.entity.LabSession;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Mapper
public interface LabSessionRepository extends BaseRepository<LabSession, Long> {
    default List<LabSession> findByUserIdIn(Collection<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) return List.of();
        return selectList(Wrappers.<LabSession>lambdaQuery()
                .in(LabSession::getUserId, userIds));
    }

    @Select("SELECT * FROM lab_sessions WHERE user_id = #{userId} ORDER BY start_time DESC")
    List<LabSession> findByUserIdOrderByStartTimeDesc(@Param("userId") Long userId);

    @Select("""
            SELECT * FROM lab_sessions
            WHERE user_id = #{userId} AND experiment_code = #{experimentCode}
            ORDER BY start_time DESC
            """)
    List<LabSession> findByUserIdAndExperimentCodeOrderByStartTimeDesc(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode);

    @Select("""
            SELECT s.* FROM lab_sessions s
            WHERE s.user_id = #{userId} AND s.history_archived = FALSE
              AND (EXISTS (SELECT 1 FROM chat_messages m WHERE m.session_id = s.id)
                OR EXISTS (SELECT 1 FROM session_data_logs d WHERE d.session_id = s.id))
            ORDER BY s.start_time DESC
            """)
    List<LabSession> findConversationSessionsByUserId(@Param("userId") Long userId);

    @Select("""
            SELECT s.* FROM lab_sessions s
            WHERE s.user_id = #{userId} AND s.experiment_code = #{experimentCode} AND s.history_archived = FALSE
              AND (EXISTS (SELECT 1 FROM chat_messages m WHERE m.session_id = s.id)
                OR EXISTS (SELECT 1 FROM session_data_logs d WHERE d.session_id = s.id))
            ORDER BY s.start_time DESC
            """)
    List<LabSession> findConversationSessionsByUserIdAndExperimentCode(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode);

    @Select("""
            SELECT * FROM lab_sessions
            WHERE user_id = #{userId} AND experiment_code = #{experimentCode} AND status = #{status}
            ORDER BY start_time DESC LIMIT 1
            """)
    Optional<LabSession> findFirstByUserIdAndExperimentCodeAndStatusOrderByStartTimeDesc(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode,
            @Param("status") String status);

    @Select("""
            SELECT * FROM lab_sessions
            WHERE user_id = #{userId} AND experiment_code = #{experimentCode}
              AND history_archived = FALSE AND status = #{status}
            ORDER BY start_time DESC LIMIT 1
            """)
    Optional<LabSession> findFirstByUserIdAndExperimentCodeAndHistoryArchivedFalseAndStatusOrderByStartTimeDesc(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode,
            @Param("status") String status);

    @Select("""
            SELECT * FROM lab_sessions
            WHERE user_id = #{userId} AND experiment_code = #{experimentCode}
            ORDER BY start_time DESC LIMIT 1
            """)
    Optional<LabSession> findFirstByUserIdAndExperimentCodeOrderByStartTimeDesc(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode);

    @Select("""
            SELECT * FROM lab_sessions
            WHERE user_id = #{userId} AND experiment_code = #{experimentCode} AND history_archived = FALSE
            ORDER BY start_time DESC LIMIT 1
            """)
    Optional<LabSession> findFirstByUserIdAndExperimentCodeAndHistoryArchivedFalseOrderByStartTimeDesc(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode);

    @Select("""
            SELECT * FROM lab_sessions
            WHERE user_id = #{userId} AND history_archived = FALSE
            ORDER BY start_time DESC
            """)
    List<LabSession> findByUserIdAndHistoryArchivedFalseOrderByStartTimeDesc(@Param("userId") Long userId);

    @Select("""
            SELECT * FROM lab_sessions
            WHERE user_id = #{userId} AND experiment_code = #{experimentCode} AND history_archived = FALSE
            ORDER BY start_time DESC
            """)
    List<LabSession> findByUserIdAndExperimentCodeAndHistoryArchivedFalseOrderByStartTimeDesc(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode);

    @Select("""
            SELECT * FROM lab_sessions
            WHERE user_id = #{userId} AND experiment_code = #{experimentCode} AND history_archived = TRUE
            ORDER BY start_time DESC
            """)
    List<LabSession> findByUserIdAndExperimentCodeAndHistoryArchivedTrueOrderByStartTimeDesc(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode);

    @Select("SELECT * FROM lab_sessions WHERE id = #{id} AND user_id = #{userId}")
    Optional<LabSession> findByIdAndUserId(@Param("id") Long id, @Param("userId") Long userId);

    @Select("""
            SELECT EXISTS(
                SELECT 1 FROM lab_sessions
                WHERE user_id = #{userId} AND experiment_code = #{experimentCode} AND status = #{status}
            )
            """)
    boolean existsByUserIdAndExperimentCodeAndStatus(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode,
            @Param("status") String status);

    default List<LabSession> findByExperimentCodeAndUserIdInOrderByStartTimeDesc(
            String experimentCode,
            Collection<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) return List.of();
        return selectList(Wrappers.<LabSession>lambdaQuery()
                .eq(LabSession::getExperimentCode, experimentCode)
                .in(LabSession::getUserId, userIds)
                .orderByDesc(LabSession::getStartTime));
    }

    @Select("SELECT * FROM lab_sessions WHERE status = #{status} ORDER BY start_time DESC")
    List<LabSession> findByStatusOrderByStartTimeDesc(@Param("status") String status);

    @Select("""
            SELECT * FROM lab_sessions
            WHERE status = #{status} AND student_class <=> #{studentClass}
            ORDER BY start_time DESC
            """)
    List<LabSession> findByStatusAndStudentClassOrderByStartTimeDesc(
            @Param("status") String status,
            @Param("studentClass") String studentClass);

    @Select("SELECT COUNT(*) FROM lab_sessions WHERE status = #{status}")
    long countByStatus(@Param("status") String status);

    @Select("SELECT COUNT(*) FROM lab_sessions WHERE status = #{status} AND student_class <=> #{studentClass}")
    long countByStatusAndStudentClass(
            @Param("status") String status,
            @Param("studentClass") String studentClass);

    @Select("SELECT * FROM lab_sessions WHERE id = #{id} LOCK IN SHARE MODE")
    Optional<LabSession> findByIdForShare(@Param("id") Long id);
}
