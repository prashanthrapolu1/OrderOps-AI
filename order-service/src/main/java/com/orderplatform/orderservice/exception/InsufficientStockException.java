package com.orderplatform.orderservice.exception;

/**
 * Thrown when a product does not have enough stock to fulfill an order item.
 */
public class InsufficientStockException extends RuntimeException {

    public InsufficientStockException(String message) {
        super(message);
    }
}
