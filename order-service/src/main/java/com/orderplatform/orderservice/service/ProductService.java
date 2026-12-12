package com.orderplatform.orderservice.service;

import com.orderplatform.orderservice.dto.ProductDto;
import com.orderplatform.orderservice.entity.Product;
import com.orderplatform.orderservice.exception.ResourceNotFoundException;
import com.orderplatform.orderservice.repository.ProductRepository;
import java.util.List;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Business logic for managing products with Redis cache-aside support.
 */
@Service
public class ProductService {

    private final ProductRepository productRepository;

    public ProductService(ProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    /**
     * Returns all products, cached in Redis under key {@code products::all} for 10 minutes.
     */
    @Cacheable(value = "products", key = "'all'")
    @Transactional(readOnly = true)
    public List<ProductDto> getAllProducts() {
        return productRepository.findAll()
                .stream()
                .map(this::toDto)
                .toList();
    }

    /**
     * Updates a product and evicts the cached product list so subsequent reads see fresh data.
     */
    @CacheEvict(value = "products", allEntries = true)
    @Transactional
    public ProductDto updateProduct(Long id, ProductDto request) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Product not found with id: " + id));

        product.setName(request.name());
        product.setDescription(request.description());
        product.setPrice(request.price());
        product.setStock(request.stock());

        Product saved = productRepository.save(product);
        return toDto(saved);
    }

    private ProductDto toDto(Product product) {
        return new ProductDto(
                product.getId(),
                product.getName(),
                product.getDescription(),
                product.getPrice(),
                product.getStock()
        );
    }
}
