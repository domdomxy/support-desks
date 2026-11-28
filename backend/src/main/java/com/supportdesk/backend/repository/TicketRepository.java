package com.supportdesk.backend.repository;

import com.supportdesk.backend.domain.Ticket;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface TicketRepository extends JpaRepository<Ticket, Long> {

    List<Ticket> findByOwnerId(Long ownerId, Sort sort);

    /** Used when an admin deletes a category: its tickets stay, without a category. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Ticket t set t.category = null where t.category.id = :categoryId")
    int clearCategory(@Param("categoryId") Long categoryId);
}
