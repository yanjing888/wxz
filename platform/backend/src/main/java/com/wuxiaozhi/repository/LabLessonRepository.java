package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.LabLesson;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.Optional;

@Mapper
public interface LabLessonRepository extends BaseRepository<LabLesson, Long> {
    @Select("""
            SELECT * FROM lab_lessons
            WHERE room_id = #{roomId} AND status = #{status}
            ORDER BY started_at DESC LIMIT 1
            """)
    Optional<LabLesson> findFirstByRoomIdAndStatusOrderByStartedAtDesc(
            @Param("roomId") Long roomId,
            @Param("status") String status);
}
