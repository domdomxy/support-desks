package com.supportdesk.backend.config;

import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.CreateMessageRequest;
import com.supportdesk.backend.dto.CreateTicketRequest;
import com.supportdesk.backend.repository.CategoryRepository;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.security.PasswordHasher;
import com.supportdesk.backend.service.TicketService;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Creates demo users with tickets, so every view has content: tickets in every status, with conversations between
 * the requester and the admin (when the admin account exists).
 * All demo accounts use the password "Password123!". Disable with app.seed-demo-data=false.
 * The database survives restarts, so this only runs once: when the demo users already exist it does nothing.
 */
@Component
@ConditionalOnProperty(name = "app.seed-demo-data", havingValue = "true")
public class DemoDataLoader implements CommandLineRunner {

    private static final String DEMO_PASSWORD = "Password123!";
    private static final String FIRST_DEMO_EMAIL = "amira@example.com";

    private final UserRepository users;
    private final PasswordHasher hasher;
    private final TicketService tickets;
    private final CategoryRepository categories;

    public DemoDataLoader(UserRepository users, PasswordHasher hasher, TicketService tickets,
                          CategoryRepository categories) {
        this.users = users;
        this.hasher = hasher;
        this.tickets = tickets;
        this.categories = categories;
    }

    @Override
    public void run(String... args) {
        if (users.existsByEmail(FIRST_DEMO_EMAIL)) {
            return; // seeded on an earlier start
        }

        AuthUser amira = demoUser("Amira Ben Salah", FIRST_DEMO_EMAIL);
        AuthUser youssef = demoUser("Youssef Trabelsi", "youssef@example.com");
        AuthUser sarra = demoUser("Sarra Mansour", "sarra@example.com");
        AuthUser karim = demoUser("Karim Jebali", "karim@example.com");
        AuthUser nour = demoUser("Nour Gharbi", "nour@example.com");
        AuthUser mehdi = demoUser("Mehdi Khelifi", "mehdi@example.com");
        AuthUser ines = demoUser("Ines Bouzid", "ines@example.com");

        AuthUser admin = users.findByRole(Role.ADMIN).stream().findFirst()
                .map(a -> new AuthUser(a.getId(), a.getRole()))
                .orElse(null); // AdminBootstrap runs before this loader, so normally there is one

        // ---- Amira ----
        Ticket websiteDown = ticket(amira, "Website is down for all customers",
                "Since 9am every page returns an error. This is urgent, we are losing orders.", "Technical");
        Ticket profilePicture = ticket(amira, "Profile picture not saved",
                "When I upload a new profile picture and refresh, the old one comes back.", "Account");
        Ticket darkMode = ticket(amira, "Dark mode for the dashboard",
                "It would be great to have a dark theme on the dashboard, my eyes get tired in the evening. Not urgent.",
                "Feature request");

        // ---- Youssef ----
        Ticket invoices = ticket(youssef, "How to export my invoices?",
                "I have a question about exporting last year's invoices to PDF.", "Billing");
        Ticket breach = ticket(youssef, "Possible data breach on my account",
                "I received a login alert from a country I have never visited.", "Account");
        Ticket doubleCharge = ticket(youssef, "Charged twice for my subscription",
                "My card was charged twice this month for the same subscription. Please check and refund the extra payment.",
                "Billing");

        // ---- Sarra ----
        Ticket resetEmail = ticket(sarra, "Password reset email never arrives",
                "I ask for a password reset several times but the email does not reach my inbox, even in the spam folder.",
                "Account");
        Ticket slowPages = ticket(sarra, "Reports page is very slow",
                "The monthly reports page takes more than a minute to open since last week. Other pages are fine.",
                "Technical");

        // ---- Karim ----
        Ticket crashes = ticket(karim, "App keeps crashing when I upload a file",
                "Every time I upload a PDF larger than a few pages the app crashes and I lose what I typed.",
                "Technical");
        Ticket changeEmail = ticket(karim, "Change the email of my account",
                "I changed jobs and I would like to move my account to my new email address.", "Account");

        // ---- Nour ----
        Ticket exportCsv = ticket(nour, "Export the ticket list to CSV",
                "Could you add a button to export the list of tickets to a CSV file? I need it for my monthly report.",
                "Feature request");
        Ticket invoiceName = ticket(nour, "Wrong company name on my invoice",
                "The invoice for November shows an old company name. How can I correct it?", "Billing");

        // ---- Mehdi ----
        Ticket notifications = ticket(mehdi, "No notification when support replies",
                "I never get a notification when someone from support answers my ticket, I only see it when I come back.",
                "Other");
        Ticket loginLoop = ticket(mehdi, "Cannot sign in, the page keeps reloading",
                "After I enter my password the login page just reloads and nothing happens. It worked yesterday.",
                "Technical");

        // ---- Ines ----
        Ticket deleteAccount = ticket(ines, "How do I delete my account?",
                "I no longer use the service and I would like to know how to delete my account and my data.", "Account");
        ticket(ines, "Add French language support",
                "Most of my colleagues prefer French. Is a French version of the interface planned?",
                "Feature request");

        if (admin == null) {
            return;
        }

        // ---- conversations: support answered and waits for the requester ----
        conversation(websiteDown, admin, amira,
                "admin: Thanks for reporting this. We can see the errors on our side and the team is already on it. Did anything change on your site this morning?",
                "user: Nothing on our side, we did not deploy anything. The checkout page is also failing now.",
                "admin: Understood. The cause is a failed database connection and we are restoring it now. I will update you here as soon as the site is back.");

        conversation(breach, admin, youssef,
                "admin: We take this seriously. Please change your password now and tell us the time of the alert, if you remember it.",
                "user: I changed my password. The alert came last night around 11pm.",
                "admin: Thank you. We are checking the sign-in history of your account and will write here with what we find.");

        conversation(slowPages, admin, sarra,
                "admin: Thanks for the details. Which date range do you select on the reports page when it is slow?",
                "user: The whole year. With one month it opens in a few seconds.",
                "admin: That explains it, the yearly report reads a lot of data. We are optimizing it. In the meantime, a quarter at a time should be faster.");

        conversation(notifications, admin, mehdi,
                "admin: Are the notifications also missing in the bell at the top of the page, or only outside the app?");

        // ---- conversations: the requester wrote last, so support has to answer ----
        conversation(profilePicture, admin, amira,
                "admin: Which browser are you using, and what is the size of the picture you upload?",
                "user: I use Chrome and the picture is about 3 MB, a JPG. It looks saved until I refresh the page.");

        conversation(crashes, admin, karim,
                "admin: Can you tell us roughly how large the PDF is, and whether it crashes with every file or only with this one?",
                "user: The file is about 4 MB. A small one of 200 KB uploads fine, so it is probably the size.");

        conversation(loginLoop, admin, mehdi,
                "admin: Sorry about that. Please try signing in from a private window and tell us if it works there.",
                "user: In a private window it works, but in my normal window it still reloads.");

        // ---- conversations that ended well ----
        conversation(invoices, admin, youssef,
                "admin: Open the Billing page, choose the year, then use the export button above the list to get a PDF of all invoices of that year.",
                "user: Found it, the export works. Thank you for the quick answer!");
        move(admin, invoices, Status.RESOLVED);

        conversation(doubleCharge, admin, youssef,
                "admin: I am sorry for that. I can see the second payment on our side and I have started the refund. It usually appears on your card within 3 to 5 working days.",
                "user: Great, thank you. I will watch my statement.",
                "admin: You are welcome. I will close this ticket once the refund is confirmed.");
        move(admin, doubleCharge, Status.RESOLVED);

        conversation(resetEmail, admin, sarra,
                "admin: We found the problem: the email provider of your company blocked our messages. We have sent the link again through another route, please check your inbox.",
                "user: It arrived and I could set a new password. Thank you!");
        move(admin, resetEmail, Status.RESOLVED);
        move(admin, resetEmail, Status.CLOSED);

        conversation(changeEmail, admin, karim,
                "admin: You can change it yourself: open your account page, edit your email and enter your current password to confirm.",
                "user: Done, thank you. Everything works with the new address.");
        move(admin, changeEmail, Status.RESOLVED);
        move(admin, changeEmail, Status.CLOSED);

        conversation(invoiceName, admin, nour,
                "admin: Please send us the correct company name and we will issue a corrected invoice.",
                "user: The correct name is Gharbi Consulting.",
                "admin: Thank you, the corrected invoice is now in your billing page.");
        move(admin, invoiceName, Status.RESOLVED);

        conversation(deleteAccount, admin, ines,
                "admin: Account deletion is done by our team. Please confirm that you want all your data removed, because it cannot be restored.",
                "user: Yes, I confirm.",
                "admin: Your account and data have been removed from our systems. Thanks for having used the service.");
        move(admin, deleteAccount, Status.RESOLVED);
        move(admin, deleteAccount, Status.CLOSED);

        // ---- feature requests ----
        conversation(darkMode, admin, amira,
                "admin: Thanks for the suggestion, a dark theme is on our list. We will tell you here when it is available.");

        conversation(exportCsv, admin, nour,
                "admin: Good idea. Which columns do you need in the file?",
                "user: Title, category, status, priority and the creation date would be enough.");

        // "Add French language support" stays untouched on purpose: a new ticket nobody has answered yet
    }

    private Ticket ticket(AuthUser owner, String title, String description, String category) {
        return tickets.create(owner, new CreateTicketRequest(title, description, categoryId(category)));
    }

    /**
     * Posts a short conversation: each line starts with "admin: " or "user: " to say who writes it.
     * It goes through the normal service, so the status, notifications and history react as in real use.
     */
    private void conversation(Ticket ticket, AuthUser admin, AuthUser owner, String... lines) {
        for (String line : lines) {
            boolean fromAdmin = line.startsWith("admin: ");
            String body = line.substring(fromAdmin ? "admin: ".length() : "user: ".length());
            tickets.addMessage(fromAdmin ? admin : owner, ticket.getId(), new CreateMessageRequest(body));
        }
    }

    /** Moves a ticket one step along the workflow, as an admin would. */
    private void move(AuthUser admin, Ticket ticket, Status next) {
        tickets.changeStatus(admin, ticket.getId(), next);
    }

    /** The default categories are created by CategoryBootstrap, which runs first. */
    private Long categoryId(String name) {
        return categories.findByNameIgnoreCase(name).orElseThrow().getId();
    }

    private AuthUser demoUser(String name, String email) {
        User user = users.findByEmail(email)
                .orElseGet(() -> users.save(new User(name, email, hasher.hash(DEMO_PASSWORD), Role.USER)));
        return new AuthUser(user.getId(), user.getRole());
    }
}
