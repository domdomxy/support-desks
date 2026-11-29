package com.supportdesk.backend.repository;

import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface TicketRepository extends JpaRepository<Ticket, Long> {

    List<Ticket> findByOwnerId(Long ownerId, Sort sort);

    List<Ticket> findByStatusIn(Collection<Status> statuses);

    /** Used when an account is deleted: the ids of every ticket the user owns, including ones they deleted from their list. */
    @Query("select t.id from Ticket t where t.ownerId = :ownerId")
    List<Long> findIdsByOwnerId(@Param("ownerId") Long ownerId);

    /** Used when an account is deleted: removes all of the user's tickets for good. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from Ticket t where t.ownerId = :ownerId")
    int deleteAllByOwnerId(@Param("ownerId") Long ownerId);

    /** Used when a user edits their profile: tickets carry a copy of the requester's name and e-mail. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Ticket t set t.requesterName = :name, t.requesterEmail = :email where t.ownerId = :ownerId")
    int updateRequester(@Param("ownerId") Long ownerId, @Param("name") String name, @Param("email") String email);

    /** Used when an admin deletes a category: its tickets stay, without a category. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Ticket t set t.category = null where t.category.id = :categoryId")
    int clearCategory(@Param("categoryId") Long categoryId);
}
