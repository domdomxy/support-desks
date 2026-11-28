package com.supportdesk.backend.repository;

import com.supportdesk.backend.domain.TicketMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface TicketMessageRepository extends JpaRepository<TicketMessage, Long> {

    List<TicketMessage> findByTicketIdOrderByCreatedAtAscIdAsc(Long ticketId);

    /** Used when an account is deleted: the conversations of its tickets go with them. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from TicketMessage m where m.ticketId in :ticketIds")
    int deleteAllByTicketIds(@Param("ticketIds") Collection<Long> ticketIds);
}
