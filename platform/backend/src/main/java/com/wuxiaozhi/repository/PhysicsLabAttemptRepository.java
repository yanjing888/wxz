package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.PhysicsLabAttempt;
import com.wuxiaozhi.entity.PhysicsLabAttempt.Header;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PhysicsLabAttemptRepository extends JpaRepository<PhysicsLabAttempt, String> {
    List<Header> findByAssignmentIdOrderByAttemptNoDesc(Long assignmentId);
    Optional<Header> findTopByAssignmentIdOrderByAttemptNoDesc(Long assignmentId);
    List<Header> findByExperimentCodeAndUserIdInOrderByStartedAtDesc(String code, Collection<Long> studentIds);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<PhysicsLabAttempt> findFirstByAssignmentIdOrderByAttemptNoDesc(Long assignmentId);
    Optional<PhysicsLabAttempt> findByIdAndAssignmentId(String id, Long assignmentId);
}
