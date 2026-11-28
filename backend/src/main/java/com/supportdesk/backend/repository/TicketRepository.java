package com.supportdesk.backend.repository;

import com.supportdesk.backend.domain.Ticket;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TicketRepository extends JpaRepository<Ticket, Long> {

    List<Ticket> findByOwnerId(Long ownerId, Sort sort);
}
