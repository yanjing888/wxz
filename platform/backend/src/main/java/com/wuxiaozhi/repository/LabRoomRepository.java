package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.LabRoom;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.Optional;

@Mapper
public interface LabRoomRepository extends BaseRepository<LabRoom, Long> {
    @Select("SELECT * FROM lab_rooms WHERE experiment_code = #{code}")
    Optional<LabRoom> findByExperimentCode(@Param("code") String code);

    @Select("SELECT * FROM lab_rooms WHERE id = #{id} FOR UPDATE")
    Optional<LabRoom> lockById(@Param("id") Long id);
}
