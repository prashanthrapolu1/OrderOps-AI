import { Injectable, computed, signal } from '@angular/core';
import { CartItem, Product } from '../models/order.model';

/**
 * Signal-based shopping cart state.
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  readonly userId = signal<string>('demo-user-1');
  readonly items = signal<CartItem[]>([]);

  readonly totalItems = computed(() =>
    this.items().reduce((sum, item) => sum + item.quantity, 0)
  );

  readonly totalAmount = computed(() =>
    this.items().reduce((sum, item) => sum + item.product.price * item.quantity, 0)
  );

  addItem(product: Product, quantity = 1): void {
    this.items.update((current) => {
      const existing = current.find((i) => i.product.id === product.id);
      if (existing) {
        return current.map((i) =>
          i.product.id === product.id
            ? { ...i, quantity: Math.min(i.quantity + quantity, product.stock) }
            : i
        );
      }
      return [...current, { product, quantity }];
    });
  }

  updateQuantity(productId: number, quantity: number): void {
    if (quantity <= 0) {
      this.removeItem(productId);
      return;
    }
    this.items.update((current) =>
      current.map((i) =>
        i.product.id === productId ? { ...i, quantity } : i
      )
    );
  }

  removeItem(productId: number): void {
    this.items.update((current) => current.filter((i) => i.product.id !== productId));
  }

  clear(): void {
    this.items.set([]);
  }
}
