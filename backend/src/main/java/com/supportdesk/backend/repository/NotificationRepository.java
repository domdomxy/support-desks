package com.supportdesk.backend.repository;

import com.supportdesk.backend.domain.Notification;
import com.supportdesk.backend.domain.NotificationType;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    List<Notification> findTop50ByRecipientIdOrderByCreatedAtDescIdDesc(Long recipientId);

    long countByRecipientIdAndSeenFalse(Long recipientId);

    List<Notification> findByRecipientIdAndSeenFalse(Long recipientId);

    List<Notification> findByRecipientIdAndTicketIdAndTypeAndSeenFalse(Long recipientId, Long ticketId, NotificationType type);

    Optional<Notification> findByIdAndRecipientId(Long id, Long recipientId);
}
