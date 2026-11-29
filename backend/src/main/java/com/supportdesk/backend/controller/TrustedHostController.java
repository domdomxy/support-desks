package com.supportdesk.backend.controller;

import com.supportdesk.backend.dto.TrustedHostsResponse;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.service.TrustedHostService;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Backs the "Trust links from ... from now on" box in the "Leaving Support desk?" prompt and the
 * Trusted sites card on the Account page. There is no GET: the list comes with the signed-in user.
 */
@RestController
@RequestMapping("/api/trusted-hosts")
public class TrustedHostController {

    private final TrustedHostService service;

    public TrustedHostController(TrustedHostService service) {
        this.service = service;
    }

    @PutMapping("/{host}")
    public TrustedHostsResponse trust(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                      @PathVariable String host) {
        return service.trust(caller, host);
    }

    @DeleteMapping("/{host}")
    public TrustedHostsResponse revoke(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                       @PathVariable String host) {
        return service.revoke(caller, host);
    }

    @DeleteMapping
    public TrustedHostsResponse revokeAll(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller) {
        return service.revokeAll(caller);
    }
}
