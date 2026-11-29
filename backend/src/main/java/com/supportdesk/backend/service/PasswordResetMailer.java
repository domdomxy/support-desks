package com.supportdesk.backend.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

/**
 * Delivers the reset link. With a mail server configured (spring.mail.host, see the README) it is sent as an
 * e-mail. Without one, which is how the project runs on a developer's machine, the link is written to the
 * backend log instead, so the feature can still be tried end to end.
 */
@Component
public class PasswordResetMailer {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetMailer.class);

    private final ObjectProvider<JavaMailSender> mailSender;
    private final String from;

    public PasswordResetMailer(ObjectProvider<JavaMailSender> mailSender,
                               @Value("${app.mail.from:no-reply@supportdesk.local}") String from) {
        this.mailSender = mailSender;
        this.from = from;
    }

    /** Never throws: a mail server that is down must not change what the person sees (see PasswordResetService). */
    public void sendResetLink(String to, String name, String link, long validMinutes) {
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null) {
            log.info("No mail server configured (spring.mail.host). Password reset link for {} (valid {} minutes): {}",
                    to, validMinutes, link);
            return;
        }
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(from);
            message.setTo(to);
            message.setSubject("Reset your Support desk password");
            message.setText("Hello " + name + ",\n\n"
                    + "Somebody asked to reset the password of your Support desk account. "
                    + "Open this link to choose a new one:\n\n"
                    + link + "\n\n"
                    + "The link works once and expires in " + validMinutes + " minutes. "
                    + "If it was not you, ignore this message: your password has not changed.\n");
            sender.send(message);
        } catch (MailException e) {
            log.error("Could not send the password reset e-mail to {}: {}", to, e.getMessage());
        }
    }
}
