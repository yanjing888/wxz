package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.User;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Optional;

@Mapper
public interface UserRepository extends BaseRepository<User, Long> {
    @Select("SELECT * FROM users WHERE `role` = 'ADMIN' ORDER BY id FOR UPDATE")
    List<User> lockAdmins();

    @Select("SELECT * FROM users WHERE id = #{id} FOR UPDATE")
    Optional<User> lockById(@Param("id") Long id);

    @Select("SELECT * FROM users WHERE username = #{username}")
    Optional<User> findByUsername(@Param("username") String username);

    @Select("SELECT * FROM users WHERE display_name = #{displayName} LIMIT 1")
    Optional<User> findFirstByDisplayName(@Param("displayName") String displayName);

    @Select("SELECT EXISTS(SELECT 1 FROM users WHERE username = #{username})")
    boolean existsByUsername(@Param("username") String username);

    @Select("SELECT * FROM users WHERE `role` = #{role} ORDER BY display_name")
    List<User> findByRoleOrderByDisplayNameAsc(@Param("role") String role);

    @Select("""
            SELECT * FROM users
            WHERE `role` = #{role} AND student_class <=> #{studentClass}
            ORDER BY display_name
            """)
    List<User> findByRoleAndStudentClassOrderByDisplayNameAsc(
            @Param("role") String role,
            @Param("studentClass") String studentClass);

    @Select("SELECT COUNT(*) FROM users WHERE `role` = #{role}")
    long countByRole(@Param("role") String role);

    @Select("SELECT COUNT(*) FROM users WHERE `role` = #{role} AND student_class <=> #{studentClass}")
    long countByRoleAndStudentClass(@Param("role") String role, @Param("studentClass") String studentClass);
}
