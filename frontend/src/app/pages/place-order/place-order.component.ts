import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { CartService } from '../../services/cart.service';

@Component({
  selector: 'app-place-order',
  standalone: true,
  imports: [
    CurrencyPipe,
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    RouterLink,
  ],
  template: `
    <div class="page-container">
      <h2>Place Order</h2>

      @if (cart.items().length === 0) {
        <mat-card>
          <mat-card-content>
            <p>No items in your cart.</p>
            <a mat-flat-button color="primary" routerLink="/products">Go to Products</a>
          </mat-card-content>
        </mat-card>
      } @else {
        <mat-card>
          <mat-card-content>
            <mat-form-field appearance="outline" class="full-width">
              <mat-label>User ID</mat-label>
              <input matInput [ngModel]="cart.userId()" (ngModelChange)="cart.userId.set($event)" />
            </mat-form-field>

            @for (item of cart.items(); track item.product.id) {
              <div class="summary-row">
                <span>{{ item.product.name }} &times; {{ item.quantity }}</span>
                <span>{{ item.product.price * item.quantity | currency }}</span>
              </div>
            }

            <div class="total-row">
              <strong>Order Total: {{ cart.totalAmount() | currency }}</strong>
            </div>
          </mat-card-content>
          <mat-card-actions align="end">
            <a mat-button routerLink="/cart">Back to Cart</a>
            <button
              mat-flat-button
              color="primary"
              [disabled]="submitting() || !cart.userId().trim()"
              (click)="submitOrder()"
            >
              {{ submitting() ? 'Placing Order...' : 'Confirm & Place Order' }}
            </button>
          </mat-card-actions>
        </mat-card>
      }
    </div>
  `,
  styles: [`
    .full-width {
      width: 100%;
      margin-bottom: 12px;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      padding: 8px 0;
      border-bottom: 1px solid #eee;
    }
    .total-row {
      margin-top: 16px;
      text-align: right;
      font-size: 1.15rem;
    }
  `],
})
export class PlaceOrderComponent {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  readonly cart = inject(CartService);

  readonly submitting = signal(false);

  submitOrder(): void {
    this.submitting.set(true);

    this.api
      .createOrder({
        userId: this.cart.userId().trim(),
        items: this.cart.items().map((i) => ({
          productId: i.product.id,
          quantity: i.quantity,
        })),
      })
      .subscribe({
        next: () => {
          this.cart.clear();
          this.submitting.set(false);
          this.router.navigate(['/orders']);
        },
        error: () => this.submitting.set(false),
      });
  }
}
