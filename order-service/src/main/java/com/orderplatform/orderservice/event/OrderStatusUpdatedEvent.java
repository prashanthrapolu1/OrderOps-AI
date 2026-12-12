package com.orderplatform.orderservice.event;

import com.orderplatform.orderservice.entity.OrderStatus;
import java.time.Instant;

/**
 * Kafka event published to the {@code order.status.updated} topic when an order's status changes.
 */
public record OrderStatusUpdatedEvent(
        String eventId,
        String eventType,
        Long orderId,
        String userId,
        OrderStatus previousStatus,
        OrderStatus newStatus,
        Instant updatedAt
) {
}
