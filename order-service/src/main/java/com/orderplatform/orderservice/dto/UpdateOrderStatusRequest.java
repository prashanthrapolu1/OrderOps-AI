package com.orderplatform.orderservice.dto;

import com.orderplatform.orderservice.entity.OrderStatus;
import jakarta.validation.constraints.NotNull;

/**
 * Request payload for updating an order's status.
 */
public record UpdateOrderStatusRequest(
        @NotNull(message = "status is required")
        OrderStatus status
) {
}
