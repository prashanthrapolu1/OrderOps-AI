package com.orderplatform.orderservice.dto;

import java.math.BigDecimal;

/**
 * Data transfer object for exposing product details.
 */
public record ProductDto(
        Long id,
        String name,
        String description,
        BigDecimal price,
        Integer stock
) {
}
