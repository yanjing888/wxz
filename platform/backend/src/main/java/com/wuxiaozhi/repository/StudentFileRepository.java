package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.StudentFile;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Optional;

@Mapper
public interface StudentFileRepository extends BaseRepository<StudentFile, Long> {
    @Select("SELECT * FROM student_file WHERE user_id = #{userId} ORDER BY created_at DESC")
    List<StudentFile> findByUserIdOrderByCreatedAtDesc(@Param("userId") Long userId);

    @Select("""
            SELECT * FROM student_file
            WHERE user_id = #{userId} AND experiment_code = #{experimentCode}
            ORDER BY created_at DESC
            """)
    List<StudentFile> findByUserIdAndExperimentCodeOrderByCreatedAtDesc(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode);

    @Select("SELECT * FROM student_file WHERE id = #{id} AND user_id = #{userId}")
    Optional<StudentFile> findByIdAndUserId(@Param("id") Long id, @Param("userId") Long userId);

    @Select("SELECT COUNT(*) FROM student_file WHERE user_id = #{userId}")
    long countByUserId(@Param("userId") Long userId);
}
