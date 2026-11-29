package com.supportdesk.backend.repository;

import com.supportdesk.backend.domain.QuickReply;
import com.supportdesk.backend.domain.Role;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface QuickReplyRepository extends JpaRepository<QuickReply, Long> {

    List<QuickReply> findByCategoryIdOrderByIdAsc(Long categoryId);

    List<QuickReply> findByCategoryIdAndAudienceOrderByIdAsc(Long categoryId, Role audience);

    Optional<QuickReply> findByCategoryIdAndAudienceAndLabelIgnoreCase(Long categoryId, Role audience, String label);

    long countByCategoryIdAndAudience(Long categoryId, Role audience);

    /** Used when an admin deletes a category: its quick replies go with it. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from QuickReply q where q.category.id = :categoryId")
    int deleteByCategory(@Param("categoryId") Long categoryId);
}
