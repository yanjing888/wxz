package com.wuxiaozhi.repository;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.wuxiaozhi.entity.StudentExperimentAssignment;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Mapper
public interface StudentExperimentAssignmentRepository extends BaseRepository<StudentExperimentAssignment, Long> {
    @Select("SELECT * FROM student_experiment_assignments WHERE user_id = #{userId} ORDER BY experiment_code")
    List<StudentExperimentAssignment> findByUserIdOrderByExperimentCodeAsc(@Param("userId") Long userId);

    @Select("SELECT * FROM student_experiment_assignments WHERE user_id = #{userId} ORDER BY assigned_at, id")
    List<StudentExperimentAssignment> findByUserIdOrderByAssignedAtAscIdAsc(@Param("userId") Long userId);

    @Select("""
            SELECT * FROM student_experiment_assignments
            WHERE user_id = #{userId} AND experiment_code = #{experimentCode}
            """)
    Optional<StudentExperimentAssignment> findByUserIdAndExperimentCode(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode);

    default List<StudentExperimentAssignment> findByUserIdIn(Collection<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) return List.of();
        return selectList(Wrappers.<StudentExperimentAssignment>lambdaQuery()
                .in(StudentExperimentAssignment::getUserId, userIds));
    }

    @Select("SELECT * FROM student_experiment_assignments WHERE experiment_code = #{experimentCode}")
    List<StudentExperimentAssignment> findByExperimentCode(@Param("experimentCode") String experimentCode);

    @Select("""
            SELECT EXISTS(
                SELECT 1 FROM student_experiment_assignments
                WHERE user_id = #{userId} AND experiment_code = #{experimentCode}
            )
            """)
    boolean existsByUserIdAndExperimentCode(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode);

    @Delete("DELETE FROM student_experiment_assignments WHERE user_id = #{userId}")
    void deleteByUserId(@Param("userId") Long userId);

    @Delete("""
            DELETE FROM student_experiment_assignments
            WHERE user_id = #{userId} AND experiment_code = #{experimentCode}
            """)
    void deleteByUserIdAndExperimentCode(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode);
}
