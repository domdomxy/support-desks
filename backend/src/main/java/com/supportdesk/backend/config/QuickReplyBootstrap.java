package com.supportdesk.backend.config;

import com.supportdesk.backend.domain.QuickReply;
import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.repository.CategoryRepository;
import com.supportdesk.backend.repository.QuickReplyRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Starts the quick replies with a few useful ones for the default categories, once, when there are none.
 * Admins can change, add and delete them afterwards (a category added later starts with none).
 * The USER texts avoid wording that raises a ticket's priority (see PriorityClassifier), because they are
 * sent as a requester's message.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 1) // right after CategoryBootstrap, before the demo data
public class QuickReplyBootstrap implements CommandLineRunner {

    private record Seed(String label, String text) {
    }

    private record SeedSet(List<Seed> support, List<Seed> user) {
    }

    private static final Map<String, SeedSet> DEFAULTS = Map.of(
            "Technical", new SeedSet(
                    List.of(
                            new Seed("Ask for steps to reproduce",
                                    "To reproduce the problem on our side, could you list the steps you followed, "
                                            + "what you expected to happen and what happened instead?"),
                            new Seed("Ask for a screenshot",
                                    "Could you attach a screenshot, a short video or the exact message you see? "
                                            + "It will help us find the cause faster."),
                            new Seed("Ask for device and version",
                                    "Could you tell us which device, browser or app version you are using, "
                                            + "and whether the same thing happens on another one?"),
                            new Seed("Clear cache and retry",
                                    "Please try signing out, clearing your browser cache and signing in again, "
                                            + "then let us know whether the problem is still there."),
                            new Seed("Fix applied, please test",
                                    "We have applied a fix for this problem. Please try again and let us know "
                                            + "whether everything works as expected.")),
                    List.of(
                            new Seed("Steps I followed", "These are the steps I followed:"),
                            new Seed("My device and version", "I am using this device, browser and version:"),
                            new Seed("Tried it, same result",
                                    "I tried what you suggested and I get the same result. Here is what I see:"),
                            new Seed("Screenshot attached", "I have attached a screenshot of what I see."))),
            "Account", new SeedSet(
                    List.of(
                            new Seed("Confirm account email",
                                    "To protect your account, could you confirm the email address it was created with?"),
                            new Seed("Password reset steps",
                                    "You can reset your password with the \"Forgot password?\" link on the sign-in page. "
                                            + "The link we send is valid for a short time, so please use it soon after it arrives."),
                            new Seed("Check the spam folder",
                                    "If the reset email does not arrive, please check your spam folder and make sure "
                                            + "you used the email address of your account."),
                            new Seed("Account updated",
                                    "We have updated your account as you asked. Please sign out and sign in again, "
                                            + "then tell us if anything looks different from what you expected."),
                            new Seed("Never share your password",
                                    "For your security, please never write your password in a ticket. "
                                            + "We will never ask for it.")),
                    List.of(
                            new Seed("Reset email not received",
                                    "I asked for a password reset but the email has not arrived. "
                                            + "The address of my account is:"),
                            new Seed("Change my email", "I would like to change the email address of my account to:"),
                            new Seed("My account details", "Here are the details of my account:"))),
            "Billing", new SeedSet(
                    List.of(
                            new Seed("Ask for the invoice number",
                                    "Could you tell us the invoice number and the date of the charge you are asking about?"),
                            new Seed("Checking our records",
                                    "Thank you. We are checking your billing records and will come back to you here "
                                            + "with what we find."),
                            new Seed("Refund passed on",
                                    "We have passed your refund request to our billing team. Depending on your bank, "
                                            + "it can take a few business days to show on your statement."),
                            new Seed("Invoice sent",
                                    "We have sent a copy of the invoice to the email address of your account. "
                                            + "Please tell us if it does not arrive."),
                            new Seed("Plan updated",
                                    "Your plan has been updated. The change will show on your next invoice.")),
                    List.of(
                            new Seed("Invoice number", "The invoice number I am asking about is:"),
                            new Seed("Explain my invoice",
                                    "I have a question about my latest invoice. Could you please explain the amounts on it?"),
                            new Seed("Request a copy", "Could you please send me a copy of my invoice?"),
                            new Seed("Request a refund", "I would like to request a refund for:"))),
            "Feature request", new SeedSet(
                    List.of(
                            new Seed("Thanks for the idea",
                                    "Thank you for the suggestion. We have added it to our list of ideas "
                                            + "and the team will review it."),
                            new Seed("Ask for the use case",
                                    "Could you tell us more about how you would use this and what you are trying to achieve?"),
                            new Seed("Already possible", "This may already be possible. Here is how to do it:"),
                            new Seed("Planned",
                                    "Good news: this is on our plan. We cannot give a date yet, "
                                            + "but we will update this ticket when it is released."),
                            new Seed("Not planned",
                                    "Thank you for the idea. We are not planning this for now, "
                                            + "but we have kept your request on file.")),
                    List.of(
                            new Seed("What I would like", "What I would like to be able to do is:"),
                            new Seed("Why it matters", "This would help me because:"),
                            new Seed("Example", "Here is an example of how it could work:"))),
            "Other", new SeedSet(
                    List.of(
                            new Seed("Acknowledge",
                                    "Hello, thank you for contacting us. We have received your ticket and are looking "
                                            + "into it. We will update you here as soon as we know more."),
                            new Seed("Ask for details",
                                    "Could you give us a few more details about your request so we can help you properly?"),
                            new Seed("Passed to the right team",
                                    "We have passed your ticket to the right team. We will keep you informed here.")),
                    List.of(
                            new Seed("Add details", "Here is some more information that may help:"))));

    private final CategoryRepository categories;
    private final QuickReplyRepository quickReplies;

    public QuickReplyBootstrap(CategoryRepository categories, QuickReplyRepository quickReplies) {
        this.categories = categories;
        this.quickReplies = quickReplies;
    }

    @Override
    public void run(String... args) {
        if (quickReplies.count() > 0) {
            return;
        }
        List<QuickReply> toSave = new ArrayList<>();
        DEFAULTS.forEach((name, set) -> categories.findByNameIgnoreCase(name).ifPresent(category -> {
            set.support().forEach(s -> toSave.add(new QuickReply(category, Role.ADMIN, s.label(), s.text())));
            set.user().forEach(s -> toSave.add(new QuickReply(category, Role.USER, s.label(), s.text())));
        }));
        quickReplies.saveAll(toSave);
    }
}
