package com.wuxiaozhi.repository;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.wuxiaozhi.entity.LearningReflection;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Mapper
public interface LearningReflectionRepository extends BaseRepository<LearningReflection, Long> {
    @Select("""
            SELECT * FROM learning_reflections
            WHERE user_id = #{userId} AND experiment_code = #{experimentCode}
            """)
    Optional<LearningReflection> findByUserIdAndExperimentCode(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode);

    default List<LearningReflection> findByUserIdIn(Collection<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) return List.of();
        return selectList(Wrappers.<LearningReflection>lambdaQuery()
                .in(LearningReflection::getUserId, userIds));
    }
}
