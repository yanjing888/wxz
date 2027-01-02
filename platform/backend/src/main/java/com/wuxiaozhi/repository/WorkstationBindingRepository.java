package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.WorkstationBinding;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Mapper
public interface WorkstationBindingRepository extends BaseRepository<WorkstationBinding, Long> {
    @Select("SELECT * FROM workstation_bindings WHERE room_id = #{roomId}")
    List<WorkstationBinding> findByRoomId(@Param("roomId") Long roomId);

    @Select("SELECT * FROM workstation_bindings WHERE station_id = #{stationId}")
    List<WorkstationBinding> findByStationId(@Param("stationId") Long stationId);

    @Select("SELECT * FROM workstation_bindings WHERE id = #{id} LOCK IN SHARE MODE")
    Optional<WorkstationBinding> findByIdForShare(@Param("id") Long id);

    @Select("""
            <script>
            SELECT id FROM workstation_bindings
            WHERE user_id = #{userId}
            <choose>
                <when test="stationIds != null and !stationIds.isEmpty()">
                    AND station_id IN
                    <foreach collection="stationIds" item="id" open="(" separator="," close=")">#{id}</foreach>
                </when>
                <otherwise>AND FALSE</otherwise>
            </choose>
            LIMIT 2
            </script>
            """)
    List<Long> findCandidateIds(@Param("userId") Long userId, @Param("stationIds") Collection<Long> stationIds);
}
