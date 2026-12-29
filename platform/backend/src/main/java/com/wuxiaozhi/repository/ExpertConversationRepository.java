package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.ExpertConversation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface ExpertConversationRepository extends JpaRepository<ExpertConversation, String> {
    List<ExpertConversation> findByUserIdAndExpertIdAndLabSessionIdOrderByUpdatedAtDesc(
            Long userId, String expertId, Long labSessionId);

    // Archiving a LabSession only hides the lab assistant's history. Expert links have their own archive.
    @Query("""
            select c from ExpertConversation c
            where c.userId = :userId and c.expertId = :expertId
              and c.labSessionId in (
                  select s.id from LabSession s
                  where s.userId = :userId and s.experimentCode = :experimentCode
              )
            order by c.updatedAt desc, c.id
            """)
    List<ExpertConversation> findForExperiment(@Param("userId") long userId,
                                               @Param("expertId") String expertId,
                                               @Param("experimentCode") String experimentCode);
}
