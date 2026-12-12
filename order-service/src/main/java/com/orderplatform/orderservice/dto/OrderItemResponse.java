package com.orderplatform.orderservice.dto;

import java.math.BigDecimal;

/**
 * Line item representation in order responses.
 */
public record OrderItemResponse(
        Long productId,
        String productName,
        Integer quantity,
        BigDecimal unitPrice
) {
}
