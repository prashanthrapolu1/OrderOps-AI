import { CurrencyPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { CartService } from '../../services/cart.service';

@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [CurrencyPipe, MatCardModule, MatButtonModule, MatIconModule, RouterLink],
  template: `
    <div class="page-container">
      <h2>Shopping Cart</h2>

      @if (cart.items().length === 0) {
        <mat-card>
          <mat-card-content>
            <p>Your cart is empty.</p>
            <a mat-flat-button color="primary" routerLink="/products">Browse Products</a>
          </mat-card-content>
        </mat-card>
      } @else {
        <mat-card>
          <mat-card-content>
            @for (item of cart.items(); track item.product.id) {
              <div class="cart-row">
                <div>
                  <strong>{{ item.product.name }}</strong>
                  <div class="muted">{{ item.product.price | currency }} each</div>
                </div>
                <div class="actions">
                  <button mat-icon-button (click)="cart.updateQuantity(item.product.id, item.quantity - 1)">
                    <mat-icon>remove</mat-icon>
                  </button>
                  <span>{{ item.quantity }}</span>
                  <button
                    mat-icon-button
                    [disabled]="item.quantity >= item.product.stock"
                    (click)="cart.updateQuantity(item.product.id, item.quantity + 1)"
                  >
                    <mat-icon>add</mat-icon>
                  </button>
                  <button mat-icon-button color="warn" (click)="cart.removeItem(item.product.id)">
                    <mat-icon>delete</mat-icon>
                  </button>
                </div>
              </div>
            }

            <div class="total-row">
              <strong>Total: {{ cart.totalAmount() | currency }}</strong>
            </div>
          </mat-card-content>
          <mat-card-actions align="end">
            <button mat-button color="warn" (click)="cart.clear()">Clear Cart</button>
            <a mat-flat-button color="primary" routerLink="/place-order">Proceed to Checkout</a>
          </mat-card-actions>
        </mat-card>
      }
    </div>
  `,
  styles: [`
    .cart-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 0;
      border-bottom: 1px solid #eee;
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .muted {
      font-size: 0.85rem;
      color: #666;
    }
    .total-row {
      margin-top: 16px;
      text-align: right;
      font-size: 1.15rem;
    }
  `],
})
export class CartComponent {
  readonly cart = inject(CartService);
}
