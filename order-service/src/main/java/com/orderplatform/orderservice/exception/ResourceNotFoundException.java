package com.orderplatform.orderservice.exception;

/**
 * Thrown when a requested entity (e.g., Product or Order) cannot be found.
 */
public class ResourceNotFoundException extends RuntimeException {

    public ResourceNotFoundException(String message) {
        super(message);
    }
}
