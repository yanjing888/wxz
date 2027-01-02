package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.StoredUpload;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.Optional;

@Mapper
public interface StoredUploadRepository extends BaseRepository<StoredUpload, String> {
    @Override
    default boolean existsById(String filename) {
        return findSizeByFilename(filename).isPresent();
    }

    @Select("SELECT size_bytes FROM stored_uploads WHERE filename = #{filename}")
    Optional<Long> findSizeByFilename(@Param("filename") String filename);
}
