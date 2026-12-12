package com.orderplatform.orderservice.service;

import com.orderplatform.orderservice.dto.CreateOrderRequest;
import com.orderplatform.orderservice.dto.OrderItemRequest;
import com.orderplatform.orderservice.dto.OrderItemResponse;
import com.orderplatform.orderservice.dto.OrderResponse;
import com.orderplatform.orderservice.entity.Order;
import com.orderplatform.orderservice.entity.OrderItem;
import com.orderplatform.orderservice.entity.OrderStatus;
import com.orderplatform.orderservice.entity.Product;
import com.orderplatform.orderservice.event.OrderCreatedEvent;
import com.orderplatform.orderservice.event.OrderStatusUpdatedEvent;
import com.orderplatform.orderservice.exception.InsufficientStockException;
import com.orderplatform.orderservice.exception.ResourceNotFoundException;
import com.orderplatform.orderservice.repository.OrderRepository;
import com.orderplatform.orderservice.repository.ProductRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Business logic for creating, querying, and updating orders,
 * and publishing domain events to Kafka.
 */
@Service
public class OrderService {

    private final OrderRepository orderRepository;
    private final ProductRepository productRepository;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final String orderCreatedTopic;
    private final String orderStatusUpdatedTopic;

    public OrderService(
            OrderRepository orderRepository,
            ProductRepository productRepository,
            KafkaTemplate<String, Object> kafkaTemplate,
            @Value("${app.kafka.topics.order-created:order.created}") String orderCreatedTopic,
            @Value("${app.kafka.topics.order-status-updated:order.status.updated}") String orderStatusUpdatedTopic
    ) {
        this.orderRepository = orderRepository;
        this.productRepository = productRepository;
        this.kafkaTemplate = kafkaTemplate;
        this.orderCreatedTopic = orderCreatedTopic;
        this.orderStatusUpdatedTopic = orderStatusUpdatedTopic;
    }

    /**
     * Validates stock, persists the order, evicts product cache, and publishes
     * an {@link OrderCreatedEvent} keyed by {@code orderId}.
     */
    @CacheEvict(value = "products", allEntries = true)
    @Transactional
    public OrderResponse createOrder(CreateOrderRequest request) {
        Order order = new Order();
        order.setUserId(request.userId());
        order.setStatus(OrderStatus.CREATED);

        BigDecimal total = BigDecimal.ZERO;

        for (OrderItemRequest itemReq : request.items()) {
            Product product = productRepository.findById(itemReq.productId())
                    .orElseThrow(() -> new ResourceNotFoundException(
                            "Product not found with id: " + itemReq.productId()));

            if (product.getStock() < itemReq.quantity()) {
                throw new InsufficientStockException(
                        "Insufficient stock for product '" + product.getName()
                                + "'. Available: " + product.getStock()
                                + ", requested: " + itemReq.quantity());
            }

            product.setStock(product.getStock() - itemReq.quantity());
            productRepository.save(product);

            OrderItem item = new OrderItem(
                    product.getId(),
                    product.getName(),
                    itemReq.quantity(),
                    product.getPrice()
            );
            order.addItem(item);

            BigDecimal lineTotal = product.getPrice().multiply(BigDecimal.valueOf(itemReq.quantity()));
            total = total.add(lineTotal);
        }

        order.setTotalAmount(total);
        Order savedOrder = orderRepository.save(order);
        OrderResponse response = toResponse(savedOrder);

        OrderCreatedEvent event = new OrderCreatedEvent(
                UUID.randomUUID().toString(),
                "ORDER_CREATED",
                savedOrder.getId(),
                savedOrder.getUserId(),
                savedOrder.getStatus(),
                savedOrder.getTotalAmount(),
                response.items(),
                savedOrder.getCreatedAt()
        );

        // Key by orderId so all events for the same order land on the same Kafka partition
        kafkaTemplate.send(orderCreatedTopic, String.valueOf(savedOrder.getId()), event);

        return response;
    }

    @Transactional(readOnly = true)
    public OrderResponse getOrderById(Long id) {
        Order order = orderRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found with id: " + id));
        return toResponse(order);
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getOrdersByUserId(String userId) {
        return orderRepository.findByUserIdOrderByCreatedAtDesc(userId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    /**
     * Updates the order status and publishes an {@link OrderStatusUpdatedEvent} to Kafka.
     */
    @Transactional
    public OrderResponse updateOrderStatus(Long id, OrderStatus newStatus) {
        Order order = orderRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found with id: " + id));

        OrderStatus previousStatus = order.getStatus();
        order.setStatus(newStatus);
        Order savedOrder = orderRepository.save(order);

        OrderStatusUpdatedEvent event = new OrderStatusUpdatedEvent(
                UUID.randomUUID().toString(),
                "ORDER_STATUS_UPDATED",
                savedOrder.getId(),
                savedOrder.getUserId(),
                previousStatus,
                newStatus,
                Instant.now()
        );

        kafkaTemplate.send(orderStatusUpdatedTopic, String.valueOf(savedOrder.getId()), event);

        return toResponse(savedOrder);
    }

    private OrderResponse toResponse(Order order) {
        List<OrderItemResponse> itemResponses = order.getItems().stream()
                .map(item -> new OrderItemResponse(
                        item.getProductId(),
                        item.getProductName(),
                        item.getQuantity(),
                        item.getUnitPrice()
                ))
                .toList();

        return new OrderResponse(
                order.getId(),
                order.getUserId(),
                order.getStatus(),
                order.getTotalAmount(),
                itemResponses,
                order.getCreatedAt(),
                order.getUpdatedAt()
        );
    }
}
