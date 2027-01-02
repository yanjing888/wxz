package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.LabWorkstation;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Optional;

@Mapper
public interface LabWorkstationRepository extends BaseRepository<LabWorkstation, Long> {
    @Select("SELECT * FROM lab_workstations WHERE room_id = #{roomId} ORDER BY code")
    List<LabWorkstation> findByRoomIdOrderByCodeAsc(@Param("roomId") Long roomId);

    @Select("SELECT * FROM lab_workstations WHERE pair_hash = #{hash}")
    Optional<LabWorkstation> findByPairHash(@Param("hash") String hash);

    @Select("SELECT * FROM lab_workstations WHERE group_code_hash = #{hash}")
    Optional<LabWorkstation> findByGroupCodeHash(@Param("hash") String hash);

    @Select("SELECT * FROM lab_workstations WHERE terminal_hash = #{hash}")
    Optional<LabWorkstation> findByTerminalHash(@Param("hash") String hash);

    @Select("SELECT * FROM lab_workstations WHERE id = #{id} FOR UPDATE")
    Optional<LabWorkstation> lockById(@Param("id") Long id);

    @Select("SELECT * FROM lab_workstations WHERE id = #{id} LOCK IN SHARE MODE")
    Optional<LabWorkstation> findByIdForShare(@Param("id") Long id);
}
