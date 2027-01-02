package com.wuxiaozhi.repository;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.wuxiaozhi.entity.StudentClassMembership;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.Collection;
import java.util.List;

@Mapper
public interface StudentClassMembershipRepository extends BaseRepository<StudentClassMembership, Long> {
    @Select("SELECT * FROM student_class_memberships WHERE user_id = #{userId}")
    List<StudentClassMembership> findByUserId(@Param("userId") Long userId);

    @Select("SELECT * FROM student_class_memberships WHERE class_name = #{className}")
    List<StudentClassMembership> findByClassName(@Param("className") String className);

    default List<StudentClassMembership> findByUserIdIn(Collection<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) return List.of();
        return selectList(Wrappers.<StudentClassMembership>lambdaQuery()
                .in(StudentClassMembership::getUserId, userIds));
    }

    @Select("""
            SELECT EXISTS(
                SELECT 1 FROM student_class_memberships
                WHERE user_id = #{userId} AND class_name = #{className}
            )
            """)
    boolean existsByUserIdAndClassName(@Param("userId") Long userId, @Param("className") String className);
}
