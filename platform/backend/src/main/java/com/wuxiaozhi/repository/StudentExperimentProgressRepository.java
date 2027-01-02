package com.wuxiaozhi.repository;

import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import org.springframework.dao.OptimisticLockingFailureException;
import com.wuxiaozhi.entity.StudentExperimentProgress;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Mapper
public interface StudentExperimentProgressRepository extends BaseRepository<StudentExperimentProgress, Long> {
    // Concurrent simulation, submission, AI and teacher writes share one row.
    // Only write columns owned by the current action, even when clearing a value.
    private void persist(StudentExperimentProgress p, LambdaUpdateWrapper<StudentExperimentProgress> changes) {
        if (p.getId() == null) {
            insert(p);
        } else if (update(null, changes.eq(StudentExperimentProgress::getId, p.getId())) != 1) {
            throw new OptimisticLockingFailureException("实验进度已更新，请刷新后重试");
        }
    }

    private static LambdaUpdateWrapper<StudentExperimentProgress> changes(StudentExperimentProgress p) {
        return Wrappers.lambdaUpdate(StudentExperimentProgress.class)
                .set(StudentExperimentProgress::getUpdatedAt, p.getUpdatedAt());
    }

    default void savePhysicsResult(StudentExperimentProgress p) {
        persist(p, Wrappers.lambdaUpdate(StudentExperimentProgress.class)
                .set(StudentExperimentProgress::isSimulationCompleted, p.isSimulationCompleted())
                .set(StudentExperimentProgress::getSimulationScore, p.getSimulationScore())
                .set(!p.isReportCompleted() && p.getReportSessionId() == null,
                        StudentExperimentProgress::getUpdatedAt, p.getUpdatedAt()));
    }

    default void saveSimulationResult(StudentExperimentProgress p) {
        persist(p, changes(p)
                .set(StudentExperimentProgress::getSimulationResultJson, p.getSimulationResultJson())
                .set(p.isSimulationCompleted(), StudentExperimentProgress::isSimulationCompleted, true));
    }

    default void savePreLab(StudentExperimentProgress p) {
        persist(p, changes(p).set(StudentExperimentProgress::isPreLabCompleted, p.isPreLabCompleted()));
    }

    default void saveSimulationCompletion(StudentExperimentProgress p) {
        persist(p, changes(p).set(StudentExperimentProgress::isSimulationCompleted, p.isSimulationCompleted()));
    }

    default void saveRecap(StudentExperimentProgress p) {
        persist(p, changes(p).set(StudentExperimentProgress::isRecapCompleted, p.isRecapCompleted()));
    }

    default void saveDraft(StudentExperimentProgress p) {
        persist(p, changes(p).eq(StudentExperimentProgress::isReportCompleted, false)
                .set(StudentExperimentProgress::getReportSectionsJson, p.getReportSectionsJson())
                .set(StudentExperimentProgress::getReportSessionId, p.getReportSessionId()));
    }

    private static LambdaUpdateWrapper<StudentExperimentProgress> submission(StudentExperimentProgress p) {
        return changes(p)
                .set(StudentExperimentProgress::isReportCompleted, true)
                .set(StudentExperimentProgress::getReportSessionId, p.getReportSessionId())
                .set(StudentExperimentProgress::getReportSubmittedAt, p.getReportSubmittedAt())
                .set(StudentExperimentProgress::getTeacherScore, p.getTeacherScore())
                .set(StudentExperimentProgress::getTeacherComment, p.getTeacherComment())
                .set(StudentExperimentProgress::getGradingCompleted, p.getGradingCompleted())
                .set(StudentExperimentProgress::getGradingAt, p.getGradingAt());
    }

    default void submitReport(StudentExperimentProgress p) {
        persist(p, submission(p)
                .isNull(StudentExperimentProgress::getReportFileUrl)
                .set(StudentExperimentProgress::getReportSectionsJson, p.getReportSectionsJson()));
    }

    default void saveAttachment(StudentExperimentProgress p) {
        persist(p, submission(p)
                .isNull(StudentExperimentProgress::getReportFileUrl)
                .and(q -> q.isNull(StudentExperimentProgress::getGradingCompleted)
                        .or().eq(StudentExperimentProgress::getGradingCompleted, false))
                .set(StudentExperimentProgress::getReportFileUrl, p.getReportFileUrl())
                .set(StudentExperimentProgress::getReportFileName, p.getReportFileName())
                .set(StudentExperimentProgress::getReportFileType, p.getReportFileType())
                .set(StudentExperimentProgress::getReportFileSize, p.getReportFileSize())
                .set(StudentExperimentProgress::getAiReviewScore, null)
                .set(StudentExperimentProgress::getAiReviewComment, null)
                .set(StudentExperimentProgress::getAiReviewJson, null));
    }

    default void saveGrading(StudentExperimentProgress p) {
        persist(p, changes(p)
                .set(StudentExperimentProgress::getTeacherScore, p.getTeacherScore())
                .set(StudentExperimentProgress::getTeacherScoreMax, p.getTeacherScoreMax())
                .set(StudentExperimentProgress::getTeacherComment, p.getTeacherComment())
                .set(StudentExperimentProgress::getGradingCompleted, p.getGradingCompleted())
                .set(StudentExperimentProgress::getGradingAt, p.getGradingAt()));
    }

    default void saveAiReview(StudentExperimentProgress p) {
        persist(p, changes(p)
                .set(StudentExperimentProgress::getAiReviewScore, p.getAiReviewScore())
                .set(StudentExperimentProgress::getAiReviewScoreMax, p.getAiReviewScoreMax())
                .set(StudentExperimentProgress::getAiReviewComment, p.getAiReviewComment())
                .set(StudentExperimentProgress::getAiReviewJson, p.getAiReviewJson()));
    }

    default List<StudentExperimentProgress> findByUserIdIn(Collection<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) return List.of();
        return selectList(Wrappers.<StudentExperimentProgress>lambdaQuery()
                .in(StudentExperimentProgress::getUserId, userIds));
    }

    @Select("""
            SELECT * FROM student_experiment_progress
            WHERE user_id = #{userId} AND experiment_code = #{code} FOR UPDATE
            """)
    Optional<StudentExperimentProgress> lockByUserAndCode(
            @Param("userId") Long userId,
            @Param("code") String code);

    @Select("""
            SELECT * FROM student_experiment_progress
            WHERE user_id = #{userId} AND experiment_code = #{experimentCode}
            """)
    Optional<StudentExperimentProgress> findByUserIdAndExperimentCode(
            @Param("userId") Long userId,
            @Param("experimentCode") String experimentCode);

    default List<StudentExperimentProgress> findByUserIdAndExperimentCodeIn(
            Long userId,
            Collection<String> experimentCodes) {
        if (experimentCodes == null || experimentCodes.isEmpty()) return List.of();
        return selectList(Wrappers.<StudentExperimentProgress>lambdaQuery()
                .eq(StudentExperimentProgress::getUserId, userId)
                .in(StudentExperimentProgress::getExperimentCode, experimentCodes));
    }

    default List<StudentExperimentProgress> findByExperimentCodeAndUserIdIn(
            String experimentCode,
            Collection<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) return List.of();
        return selectList(Wrappers.<StudentExperimentProgress>lambdaQuery()
                .eq(StudentExperimentProgress::getExperimentCode, experimentCode)
                .in(StudentExperimentProgress::getUserId, userIds));
    }
}
