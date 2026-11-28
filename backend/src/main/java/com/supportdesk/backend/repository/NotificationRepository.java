package com.supportdesk.backend.repository;

import com.supportdesk.backend.domain.Notification;
import com.supportdesk.backend.domain.NotificationType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    List<Notification> findTop50ByRecipientIdOrderByCreatedAtDescIdDesc(Long recipientId);

    long countByRecipientIdAndSeenFalse(Long recipientId);

    List<Notification> findByRecipientIdAndSeenFalse(Long recipientId);

    List<Notification> findByRecipientIdAndTicketIdAndTypeAndSeenFalse(Long recipientId, Long ticketId, NotificationType type);

    Optional<Notification> findByIdAndRecipientId(Long id, Long recipientId);

    /** Used when an account is deleted: nobody (admins included) keeps notifications about the removed tickets. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from Notification n where n.ticketId in :ticketIds")
    int deleteAllByTicketIds(@Param("ticketIds") Collection<Long> ticketIds);

    /** Used when an account is deleted: the person's own notifications go with the account. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from Notification n where n.recipientId = :recipientId")
    int deleteAllByRecipientId(@Param("recipientId") Long recipientId);
}
