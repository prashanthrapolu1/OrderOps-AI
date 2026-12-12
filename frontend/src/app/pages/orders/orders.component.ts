import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { Order, OrderStatus } from '../../models/order.model';
import { ApiService } from '../../services/api.service';
import { CartService } from '../../services/cart.service';

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, MatCardModule, MatButtonModule, MatChipsModule],
  template: `
    <div class="page-container">
      <div class="header-row">
        <h2>My Orders ({{ cart.userId() }})</h2>
        <button mat-stroked-button (click)="loadOrders()">Refresh</button>
      </div>

      @if (orders().length === 0) {
        <mat-card>
          <mat-card-content>No orders found for this user.</mat-card-content>
        </mat-card>
      } @else {
        <div class="orders-list">
          @for (order of orders(); track order.id) {
            <mat-card>
              <mat-card-header>
                <mat-card-title>Order #{{ order.id }}</mat-card-title>
                <mat-card-subtitle>
                  {{ order.createdAt | date: 'medium' }} &bull; {{ order.totalAmount | currency }}
                </mat-card-subtitle>
                <span class="spacer"></span>
                <mat-chip>{{ order.status }}</mat-chip>
              </mat-card-header>
              <mat-card-content>
                <ul>
                  @for (item of order.items; track item.productId) {
                    <li>
                      {{ item.productName }} &times; {{ item.quantity }} ({{ item.unitPrice | currency }})
                    </li>
                  }
                </ul>
              </mat-card-content>
              <mat-card-actions align="end">
                @if (nextStatus(order.status); as next) {
                  <button mat-button color="primary" (click)="advanceStatus(order.id, next)">
                    Mark as {{ next }}
                  </button>
                }
              </mat-card-actions>
            </mat-card>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .header-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
    }
    .orders-list {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
  `],
})
export class OrdersComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly cart = inject(CartService);

  readonly orders = signal<Order[]>([]);

  ngOnInit(): void {
    this.loadOrders();
  }

  loadOrders(): void {
    this.api.getOrdersByUser(this.cart.userId()).subscribe((data) => {
      this.orders.set(data);
    });
  }

  nextStatus(current: OrderStatus): OrderStatus | null {
    const flow: Record<OrderStatus, OrderStatus | null> = {
      CREATED: 'CONFIRMED',
      CONFIRMED: 'SHIPPED',
      SHIPPED: 'DELIVERED',
      DELIVERED: null,
    };
    return flow[current];
  }

  advanceStatus(orderId: number, status: OrderStatus): void {
    this.api.updateOrderStatus(orderId, status).subscribe((updated) => {
      this.orders.update((list) => list.map((o) => (o.id === updated.id ? updated : o)));
    });
  }
}
