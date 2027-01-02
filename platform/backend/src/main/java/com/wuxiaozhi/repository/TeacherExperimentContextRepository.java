package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.TeacherExperimentContext;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.Optional;

@Mapper
public interface TeacherExperimentContextRepository extends BaseRepository<TeacherExperimentContext, Long> {
    @Select("""
            SELECT * FROM teacher_experiment_contexts
            WHERE teacher_id = #{teacherId} AND experiment_code = #{experimentCode}
            """)
    Optional<TeacherExperimentContext> findByTeacherIdAndExperimentCode(
            @Param("teacherId") Long teacherId,
            @Param("experimentCode") String experimentCode);
}
