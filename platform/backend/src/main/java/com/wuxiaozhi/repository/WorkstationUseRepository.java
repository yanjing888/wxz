package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.WorkstationUse;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface WorkstationUseRepository extends BaseRepository<WorkstationUse, Long> {
    @Select("SELECT * FROM workstation_uses WHERE station_id = #{id} AND ended_at IS NULL")
    List<WorkstationUse> findByStationIdAndEndedAtIsNull(@Param("id") Long id);

    @Select("SELECT * FROM workstation_uses WHERE user_id = #{id} AND ended_at IS NULL")
    List<WorkstationUse> findByUserIdAndEndedAtIsNull(@Param("id") Long id);

    @Select("SELECT * FROM workstation_uses WHERE lesson_id = #{id} AND ended_at IS NULL")
    List<WorkstationUse> findByLessonIdAndEndedAtIsNull(@Param("id") Long id);

    @Select("SELECT * FROM workstation_uses WHERE station_id = #{id} ORDER BY joined_at DESC LIMIT 100")
    List<WorkstationUse> findTop100ByStationIdOrderByJoinedAtDesc(@Param("id") Long id);
}
