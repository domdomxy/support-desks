package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.TrustedHostsResponse;
import com.supportdesk.backend.exception.ConflictException;
import com.supportdesk.backend.exception.UnauthorizedException;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * The "Trust links from ... from now on" list behind the "Leaving Support desk?" prompt in the Angular app.
 * It belongs to the account, so it follows the person to every device and never carries over to somebody
 * else who uses the same browser. The caller always comes from the token: nobody can change another person's list.
 */
@Service
public class TrustedHostService {

    /** Most sites one account can trust. Only a limit so the list cannot grow without end. */
    public static final int MAX = 200;

    /** Letters, digits and hyphens in dot-separated labels (an international name arrives in its "xn--" form). */
    private static final Pattern DOMAIN =
            Pattern.compile("^(?!-)[a-z0-9-]{1,63}(?<!-)(\\.(?!-)[a-z0-9-]{1,63}(?<!-))*$");
    private static final Pattern IPV6 = Pattern.compile("^\\[[0-9a-f:.]+]$");

    private final UserRepository users;

    public TrustedHostService(UserRepository users) {
        this.users = users;
    }

    @Transactional
    public TrustedHostsResponse trust(AuthUser caller, String rawHost) {
        String host = normalize(rawHost);
        if (!isHost(host)) {
            throw new IllegalArgumentException("That is not a valid site address");
        }
        User user = load(caller);
        if (!user.getTrustedHosts().contains(host)) {
            if (user.getTrustedHosts().size() >= MAX) {
                throw new ConflictException("You can trust up to " + MAX + " sites. Remove some first");
            }
            user.getTrustedHosts().add(host);
            users.save(user);
        }
        return respond(user);
    }

    @Transactional
    public TrustedHostsResponse revoke(AuthUser caller, String rawHost) {
        User user = load(caller);
        if (user.getTrustedHosts().remove(normalize(rawHost))) {
            users.save(user);
        }
        return respond(user);
    }

    @Transactional
    public TrustedHostsResponse revokeAll(AuthUser caller) {
        User user = load(caller);
        user.getTrustedHosts().clear();
        users.save(user);
        return respond(user);
    }

    /** Host names are compared in lower case, without a trailing dot. */
    static String normalize(String host) {
        String value = host == null ? "" : host.trim().toLowerCase(Locale.ROOT);
        return value.endsWith(".") ? value.substring(0, value.length() - 1) : value;
    }

    /**
     * A host name as a browser reports it (URL.hostname): a domain, a bare IPv4 address or an IPv6 address in
     * brackets. Anything else is not something a link can point at, so it is never stored.
     */
    static boolean isHost(String host) {
        if (host.isEmpty() || host.length() > 253) {
            return false;
        }
        return IPV6.matcher(host).matches() || DOMAIN.matcher(host).matches();
    }

    private User load(AuthUser caller) {
        return users.findById(caller.id())
                .orElseThrow(() -> new UnauthorizedException("This account no longer exists"));
    }

    private TrustedHostsResponse respond(User user) {
        return new TrustedHostsResponse(user.getTrustedHosts().stream().sorted().toList());
    }
}
