package com.orderplatform.orderservice.loader;

import com.orderplatform.orderservice.entity.Product;
import com.orderplatform.orderservice.repository.ProductRepository;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

/**
 * Seeds sample products into the database on startup if none exist.
 */
@Component
public class DataLoader implements CommandLineRunner {

    private final ProductRepository productRepository;

    public DataLoader(ProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    @Override
    public void run(String... args) {
        if (productRepository.count() > 0) {
            return;
        }

        List<Product> sampleProducts = List.of(
                new Product(
                        "Mechanical Keyboard",
                        "Tactile hot-swappable 75% mechanical keyboard with RGB backlight",
                        new BigDecimal("129.99"),
                        25
                ),
                new Product(
                        "Wireless Ergonomic Mouse",
                        "Precision optical mouse with multi-device Bluetooth connectivity",
                        new BigDecimal("69.50"),
                        40
                ),
                new Product(
                        "USB-C 4K Hub",
                        "7-in-1 aluminum USB-C hub with HDMI 4K60, Ethernet, and PD charging",
                        new BigDecimal("49.99"),
                        60
                ),
                new Product(
                        "27-inch QHD Monitor",
                        "IPS 144Hz QHD display with height-adjustable stand",
                        new BigDecimal("329.00"),
                        15
                ),
                new Product(
                        "Noise-Cancelling Headphones",
                        "Over-ear wireless headphones with 30-hour battery life",
                        new BigDecimal("199.00"),
                        30
                )
        );

        productRepository.saveAll(sampleProducts);
    }
}
