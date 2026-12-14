package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.OpticsSubmission;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OpticsSubmissionRepository extends JpaRepository<OpticsSubmission, Long> {
    interface Summary {
        Long getUserId();
        String getStudentClass();
        long getRevision();
        Integer getTotalScore();
        boolean getPassed();
        String getSyncedAt();
    }
    List<Summary> findByExperimentCodeAndUserIdInOrderByRevisionAsc(String code, List<Long> ids);
    Optional<OpticsSubmission> findByUserIdAndExperimentCodeAndStudentClassAndRevision(
            Long userId, String code, String studentClass, long revision);
}
