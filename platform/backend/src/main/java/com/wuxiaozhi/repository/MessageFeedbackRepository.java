package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.MessageFeedback;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Optional;

@Mapper
public interface MessageFeedbackRepository extends BaseRepository<MessageFeedback, Long> {
    @Select("SELECT * FROM message_feedbacks WHERE message_id = #{messageId} AND user_id = #{userId}")
    Optional<MessageFeedback> findByMessageIdAndUserId(
            @Param("messageId") Long messageId,
            @Param("userId") Long userId);

    @Select("""
            SELECT * FROM message_feedbacks
            WHERE user_id = #{userId} AND session_id = #{sessionId}
            ORDER BY created_at DESC
            """)
    List<MessageFeedback> findByUserIdAndSessionIdOrderByCreatedAtDesc(
            @Param("userId") Long userId,
            @Param("sessionId") Long sessionId);

    @Select("SELECT COUNT(*) FROM message_feedbacks WHERE rating = #{rating}")
    long countByRating(@Param("rating") String rating);

    @Select("SELECT COUNT(*) FROM message_feedbacks WHERE processed = FALSE")
    long countByProcessedFalse();

    @Select("""
            <script>
            SELECT * FROM message_feedbacks
            <where>
                <if test="studentClass != null and studentClass != ''">AND student_class = #{studentClass}</if>
                <if test="rating != null and rating != ''">AND rating = #{rating}</if>
                <if test="processed != null">AND processed = #{processed}</if>
                <if test="experimentCode != null and experimentCode != ''">AND experiment_code = #{experimentCode}</if>
            </where>
            ORDER BY created_at DESC
            </script>
            """)
    List<MessageFeedback> searchForTeacher(
            @Param("studentClass") String studentClass,
            @Param("rating") String rating,
            @Param("processed") Boolean processed,
            @Param("experimentCode") String experimentCode);

    @Select("""
            SELECT COUNT(*) FROM message_feedbacks
            WHERE rating = #{rating} AND student_class <=> #{studentClass}
            """)
    long countByRatingAndStudentClass(
            @Param("rating") String rating,
            @Param("studentClass") String studentClass);

    @Select("SELECT COUNT(*) FROM message_feedbacks WHERE processed = FALSE AND student_class <=> #{studentClass}")
    long countByProcessedFalseAndStudentClass(@Param("studentClass") String studentClass);

    @Select("""
            <script>
            SELECT COUNT(*) FROM message_feedbacks
            <if test="studentClass != null and studentClass != ''">WHERE student_class = #{studentClass}</if>
            </script>
            """)
    long countForTeacherClass(@Param("studentClass") String studentClass);
}
