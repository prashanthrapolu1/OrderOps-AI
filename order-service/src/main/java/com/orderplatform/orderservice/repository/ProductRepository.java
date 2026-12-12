package com.orderplatform.orderservice.repository;

import com.orderplatform.orderservice.entity.Product;
import org.springframework.data.jpa.repository.JpaRepository;

/**
 * Repository for {@link Product} entities.
 */
public interface ProductRepository extends JpaRepository<Product, Long> {
}
