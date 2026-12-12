package com.orderplatform.orderservice.event;

import com.orderplatform.orderservice.dto.OrderItemResponse;
import com.orderplatform.orderservice.entity.OrderStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * Kafka event published to the {@code order.created} topic when a new order is saved.
 */
public record OrderCreatedEvent(
        String eventId,
        String eventType,
        Long orderId,
        String userId,
        OrderStatus status,
        BigDecimal totalAmount,
        List<OrderItemResponse> items,
        Instant createdAt
) {
}
