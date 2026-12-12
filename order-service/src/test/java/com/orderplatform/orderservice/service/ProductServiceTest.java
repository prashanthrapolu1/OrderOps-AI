package com.orderplatform.orderservice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.orderplatform.orderservice.dto.ProductDto;
import com.orderplatform.orderservice.entity.Product;
import com.orderplatform.orderservice.repository.ProductRepository;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ProductServiceTest {

    @Mock
    private ProductRepository productRepository;

    private ProductService productService;

    @BeforeEach
    void setUp() {
        productService = new ProductService(productRepository);
    }

    @Test
    void getAllProducts_returnsMappedDtos() {
        Product p1 = new Product("Mouse", "Wireless", new BigDecimal("49.99"), 20);
        p1.setId(1L);

        when(productRepository.findAll()).thenReturn(List.of(p1));

        List<ProductDto> result = productService.getAllProducts();

        assertThat(result).hasSize(1);
        assertThat(result.get(0).name()).isEqualTo("Mouse");
        assertThat(result.get(0).price()).isEqualByComparingTo("49.99");
    }
}
