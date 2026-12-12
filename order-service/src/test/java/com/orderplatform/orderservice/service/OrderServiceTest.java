package com.orderplatform.orderservice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.orderplatform.orderservice.dto.CreateOrderRequest;
import com.orderplatform.orderservice.dto.OrderItemRequest;
import com.orderplatform.orderservice.dto.OrderResponse;
import com.orderplatform.orderservice.entity.Order;
import com.orderplatform.orderservice.entity.OrderStatus;
import com.orderplatform.orderservice.entity.Product;
import com.orderplatform.orderservice.event.OrderCreatedEvent;
import com.orderplatform.orderservice.event.OrderStatusUpdatedEvent;
import com.orderplatform.orderservice.exception.InsufficientStockException;
import com.orderplatform.orderservice.exception.ResourceNotFoundException;
import com.orderplatform.orderservice.repository.OrderRepository;
import com.orderplatform.orderservice.repository.ProductRepository;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.kafka.core.KafkaTemplate;

@ExtendWith(MockitoExtension.class)
class OrderServiceTest {

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private ProductRepository productRepository;

    @Mock
    private KafkaTemplate<String, Object> kafkaTemplate;

    private OrderService orderService;

    @BeforeEach
    void setUp() {
        orderService = new OrderService(
                orderRepository,
                productRepository,
                kafkaTemplate,
                "order.created",
                "order.status.updated"
        );
    }

    @Test
    void createOrder_savesOrderDeductsStockAndPublishesEvent() {
        Product product = new Product("Keyboard", "Mechanical", new BigDecimal("100.00"), 10);
        product.setId(1L);

        when(productRepository.findById(1L)).thenReturn(Optional.of(product));
        when(orderRepository.save(any(Order.class))).thenAnswer(invocation -> {
            Order saved = invocation.getArgument(0);
            saved.setId(42L);
            return saved;
        });

        CreateOrderRequest request = new CreateOrderRequest(
                "user-123",
                List.of(new OrderItemRequest(1L, 2))
        );

        OrderResponse response = orderService.createOrder(request);

        assertThat(response.id()).isEqualTo(42L);
        assertThat(response.userId()).isEqualTo("user-123");
        assertThat(response.status()).isEqualTo(OrderStatus.CREATED);
        assertThat(response.totalAmount()).isEqualByComparingTo("200.00");
        assertThat(product.getStock()).isEqualTo(8);

        verify(kafkaTemplate).send(eq("order.created"), eq("42"), any(OrderCreatedEvent.class));
    }

    @Test
    void createOrder_throwsWhenInsufficientStock() {
        Product product = new Product("Keyboard", "Mechanical", new BigDecimal("100.00"), 1);
        product.setId(1L);

        when(productRepository.findById(1L)).thenReturn(Optional.of(product));

        CreateOrderRequest request = new CreateOrderRequest(
                "user-123",
                List.of(new OrderItemRequest(1L, 5))
        );

        assertThatThrownBy(() -> orderService.createOrder(request))
                .isInstanceOf(InsufficientStockException.class)
                .hasMessageContaining("Insufficient stock");
    }

    @Test
    void updateOrderStatus_updatesAndPublishesStatusEvent() {
        Order order = new Order();
        order.setId(7L);
        order.setUserId("user-123");
        order.setStatus(OrderStatus.CREATED);
        order.setTotalAmount(new BigDecimal("50.00"));

        when(orderRepository.findById(7L)).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(invocation -> invocation.getArgument(0));

        OrderResponse response = orderService.updateOrderStatus(7L, OrderStatus.SHIPPED);

        assertThat(response.status()).isEqualTo(OrderStatus.SHIPPED);
        verify(kafkaTemplate).send(eq("order.status.updated"), eq("7"), any(OrderStatusUpdatedEvent.class));
    }

    @Test
    void getOrderById_throwsWhenNotFound() {
        when(orderRepository.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> orderService.getOrderById(99L))
                .isInstanceOf(ResourceNotFoundException.class);
    }
}
