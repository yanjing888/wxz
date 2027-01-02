package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.OpticsSubmission;
import lombok.Getter;
import lombok.Setter;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Optional;

@Mapper
public interface OpticsSubmissionRepository extends BaseRepository<OpticsSubmission, Long> {
    /** Projection omits the full report JSON when loading a class history. */
    @Getter
    @Setter
    final class Summary {
        private Long userId;
        private String studentClass;
        private long revision;
        private Integer totalScore;
        private boolean passed;
        private String syncedAt;

        public boolean getPassed() { return passed; }
    }

    @Select("""
            <script>
            SELECT user_id, student_class, revision, total_score, passed, synced_at
            FROM optics_submissions
            WHERE experiment_code = #{code}
            <choose>
                <when test="ids != null and !ids.isEmpty()">
                    AND user_id IN
                    <foreach collection="ids" item="id" open="(" separator="," close=")">#{id}</foreach>
                </when>
                <otherwise>AND FALSE</otherwise>
            </choose>
            ORDER BY revision
            </script>
            """)
    List<Summary> findByExperimentCodeAndUserIdInOrderByRevisionAsc(
            @Param("code") String code,
            @Param("ids") List<Long> ids);

    @Select("""
            SELECT * FROM optics_submissions
            WHERE user_id = #{userId} AND experiment_code = #{code}
              AND student_class = #{studentClass} AND revision = #{revision}
            """)
    Optional<OpticsSubmission> findByUserIdAndExperimentCodeAndStudentClassAndRevision(
            @Param("userId") Long userId,
            @Param("code") String code,
            @Param("studentClass") String studentClass,
            @Param("revision") long revision);
}
