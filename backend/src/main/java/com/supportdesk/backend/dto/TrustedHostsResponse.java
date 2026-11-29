package com.supportdesk.backend.dto;

import java.util.List;

/** The sites the caller trusts, sorted, after a change. */
public record TrustedHostsResponse(List<String> hosts) {
}
