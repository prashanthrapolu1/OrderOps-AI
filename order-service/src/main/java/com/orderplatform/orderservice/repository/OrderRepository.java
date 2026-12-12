package com.orderplatform.orderservice.repository;

import com.orderplatform.orderservice.entity.Order;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

/**
 * Repository for {@link Order} entities.
 */
public interface OrderRepository extends JpaRepository<Order, Long> {

    List<Order> findByUserIdOrderByCreatedAtDesc(String userId);
}
