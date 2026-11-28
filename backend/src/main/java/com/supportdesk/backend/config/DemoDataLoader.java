package com.supportdesk.backend.config;

import com.supportdesk.backend.dto.CreateTicketRequest;
import com.supportdesk.backend.service.TicketService;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Loads a few sample tickets at startup so the UI is not empty. Disable with app.seed-demo-data=false. */
@Configuration
@ConditionalOnProperty(name = "app.seed-demo-data", havingValue = "true")
public class DemoDataLoader {

    @Bean
    CommandLineRunner seedTickets(TicketService service) {
        return args -> {
            service.create(new CreateTicketRequest(
                    "Website is down for all customers",
                    "Since 9am every page returns an error. This is urgent, we are losing orders.",
                    "Amira Ben Salah", "amira@example.com"));
            service.create(new CreateTicketRequest(
                    "How to export my invoices?",
                    "I have a question about exporting last year's invoices to PDF.",
                    "Youssef Trabelsi", "youssef@example.com"));
            service.create(new CreateTicketRequest(
                    "Profile picture not saved",
                    "When I upload a new profile picture and refresh, the old one comes back.",
                    "Nour Hamdi", "nour@example.com"));
        };
    }
}
