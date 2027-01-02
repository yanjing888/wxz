package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.StepAssessment;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Optional;

@Mapper
public interface StepAssessmentRepository extends BaseRepository<StepAssessment, Long> {
    @Select("""
            SELECT * FROM step_assessments
            WHERE user_id = #{userId} AND experiment_code = #{experimentCode}
            ORDER BY step_id
            """)
    List<StepAssessment> findByUserIdAndExperimentCodeOrderByStepIdAsc(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode);

    @Select("""
            SELECT * FROM step_assessments
            WHERE user_id = #{userId} AND experiment_code = #{experimentCode} AND step_id = #{stepId}
            """)
    Optional<StepAssessment> findByUserIdAndExperimentCodeAndStepId(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode,
            @Param("stepId") int stepId);
}
