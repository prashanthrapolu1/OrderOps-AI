package com.orderplatform.orderservice.dto;

import java.time.Instant;
import java.util.Map;

/**
 * Standardized error response returned by the global exception handler.
 */
public record ApiErrorResponse(
        int status,
        String error,
        String message,
        Map<String, String> validationErrors,
        Instant timestamp
) {
}
