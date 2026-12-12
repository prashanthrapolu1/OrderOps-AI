package com.orderplatform.orderservice.entity;

/**
 * Lifecycle states of an order.
 */
public enum OrderStatus {
    CREATED,
    CONFIRMED,
    SHIPPED,
    DELIVERED
}
