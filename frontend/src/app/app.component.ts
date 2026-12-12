import { DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CartService } from './services/cart.service';
import { NotificationService } from './services/notification.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    DatePipe,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatToolbarModule,
    MatButtonModule,
    MatIconModule,
    MatBadgeModule,
    MatMenuModule,
  ],
  template: `
    <mat-toolbar color="primary">
      <span class="brand">Order &amp; Notification Platform</span>

      <a mat-button routerLink="/products" routerLinkActive="active-link">Products</a>
      <a mat-button routerLink="/cart" routerLinkActive="active-link">
        Cart ({{ cart.totalItems() }})
      </a>
      <a mat-button routerLink="/orders" routerLinkActive="active-link">My Orders</a>
      <a mat-button routerLink="/ops-assistant" routerLinkActive="active-link">Ops Assistant</a>

      <span class="spacer"></span>

      <button
        mat-icon-button
        [matMenuTriggerFor]="notifMenu"
        (click)="notifications.markAllAsRead(cart.userId())"
        aria-label="Notifications"
      >
        <mat-icon
          [matBadge]="notifications.unreadCount() > 0 ? notifications.unreadCount() : null"
          matBadgeColor="warn"
        >
          notifications
        </mat-icon>
      </button>

      <mat-menu #notifMenu="matMenu" class="notif-menu">
        @if (notifications.notifications().length === 0) {
          <div class="notif-empty">No notifications yet</div>
        } @else {
          @for (n of notifications.notifications(); track n.id) {
            <div mat-menu-item class="notif-item">
              <div class="notif-title">{{ n.title }}</div>
              <div class="notif-msg">{{ n.message }}</div>
              <div class="notif-time">{{ n.timestamp | date: 'short' }}</div>
            </div>
          }
        }
      </mat-menu>
    </mat-toolbar>

    <router-outlet />
  `,
  styles: [`
    .brand {
      font-weight: 500;
      margin-right: 16px;
    }
    .active-link {
      background: rgba(255, 255, 255, 0.15);
    }
    .notif-empty {
      padding: 12px 16px;
      color: #666;
    }
    .notif-item {
      height: auto !important;
      line-height: 1.3 !important;
      padding: 8px 16px !important;
      white-space: normal !important;
      max-width: 320px;
      border-bottom: 1px solid #eee;
    }
    .notif-title {
      font-weight: 500;
      font-size: 0.9rem;
    }
    .notif-msg {
      font-size: 0.8rem;
      color: #444;
    }
    .notif-time {
      font-size: 0.7rem;
      color: #888;
      margin-top: 2px;
    }
  `],
})
export class AppComponent implements OnInit {
  readonly cart = inject(CartService);
  readonly notifications = inject(NotificationService);

  ngOnInit(): void {
    this.notifications.connect(this.cart.userId());
  }
}
