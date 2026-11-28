package com.supportdesk.backend.repository;

import com.supportdesk.backend.domain.TicketHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface TicketHistoryRepository extends JpaRepository<TicketHistory, Long> {

    List<TicketHistory> findByTicketIdOrderByCreatedAtAscIdAsc(Long ticketId);

    /** Used when an account is deleted: the audit trail of its tickets goes with them. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from TicketHistory h where h.ticketId in :ticketIds")
    int deleteAllByTicketIds(@Param("ticketIds") Collection<Long> ticketIds);
}
