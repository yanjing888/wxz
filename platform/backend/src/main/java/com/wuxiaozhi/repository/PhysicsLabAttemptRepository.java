package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.PhysicsLabAttempt;
import com.wuxiaozhi.entity.PhysicsLabAttempt.Header;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Mapper
public interface PhysicsLabAttemptRepository extends BaseRepository<PhysicsLabAttempt, String> {
    @Select("""
            SELECT id, user_id, student_class, experiment_code, attempt_no, revision, status,
                   started_at, updated_at, submitted_at, grade_json
            FROM physics_lab_attempts WHERE assignment_id = #{assignmentId}
            ORDER BY attempt_no DESC
            """)
    List<Header> findByAssignmentIdOrderByAttemptNoDesc(@Param("assignmentId") Long assignmentId);

    @Select("""
            SELECT id, user_id, student_class, experiment_code, attempt_no, revision, status,
                   started_at, updated_at, submitted_at, grade_json
            FROM physics_lab_attempts WHERE assignment_id = #{assignmentId}
            ORDER BY attempt_no DESC LIMIT 1
            """)
    Optional<Header> findTopByAssignmentIdOrderByAttemptNoDesc(@Param("assignmentId") Long assignmentId);

    @Select("""
            <script>
            SELECT id, user_id, student_class, experiment_code, attempt_no, revision, status,
                   started_at, updated_at, submitted_at, grade_json
            FROM physics_lab_attempts WHERE experiment_code = #{code}
            <choose>
                <when test="studentIds != null and !studentIds.isEmpty()">
                    AND user_id IN
                    <foreach collection="studentIds" item="id" open="(" separator="," close=")">#{id}</foreach>
                </when>
                <otherwise>AND FALSE</otherwise>
            </choose>
            ORDER BY started_at DESC
            </script>
            """)
    List<Header> findByExperimentCodeAndUserIdInOrderByStartedAtDesc(
            @Param("code") String code,
            @Param("studentIds") Collection<Long> studentIds);

    @Select("""
            SELECT * FROM physics_lab_attempts
            WHERE assignment_id = #{assignmentId}
            ORDER BY attempt_no DESC LIMIT 1 FOR UPDATE
            """)
    Optional<PhysicsLabAttempt> findFirstByAssignmentIdOrderByAttemptNoDesc(
            @Param("assignmentId") Long assignmentId);

    @Select("SELECT * FROM physics_lab_attempts WHERE id = #{id} AND assignment_id = #{assignmentId}")
    Optional<PhysicsLabAttempt> findByIdAndAssignmentId(
            @Param("id") String id,
            @Param("assignmentId") Long assignmentId);
}
