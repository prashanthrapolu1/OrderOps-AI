import { HttpClient } from '@angular/common/http';
import { Injectable, OnDestroy, inject, signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { io, Socket } from 'socket.io-client';
import { environment } from '../../environments/environment';
import { NotificationItem } from '../models/order.model';

interface NotificationsResponse {
  notifications: NotificationItem[];
  unreadCount: number;
}

/**
 * Manages Socket.IO connection for live notifications and syncs unread state with Redis.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly snackBar = inject(MatSnackBar);

  private socket: Socket | null = null;

  readonly notifications = signal<NotificationItem[]>([]);
  readonly unreadCount = signal<number>(0);

  connect(userId: string): void {
    this.disconnect();
    this.loadHistory(userId);

    this.socket = io(environment.notificationApiUrl, {
      transports: ['websocket', 'polling'],
    });

    this.socket.on('connect', () => {
      this.socket?.emit('join', userId);
    });

    this.socket.on(
      'notification',
      (payload: { notification: NotificationItem; unreadCount: number }) => {
        this.notifications.update((list) => [payload.notification, ...list].slice(0, 50));
        this.unreadCount.set(payload.unreadCount);

        this.snackBar.open(
          `${payload.notification.title}: ${payload.notification.message}`,
          'OK',
          { duration: 5000 }
        );
      }
    );
  }

  loadHistory(userId: string): void {
    this.http
      .get<NotificationsResponse>(`${environment.notificationApiUrl}/notifications/${userId}`)
      .subscribe((res) => {
        this.notifications.set(res.notifications);
        this.unreadCount.set(res.unreadCount);
      });
  }

  markAllAsRead(userId: string): void {
    if (this.unreadCount() === 0) return;

    this.http
      .post<{ success: boolean; unreadCount: number }>(
        `${environment.notificationApiUrl}/notifications/${userId}/read`,
        {}
      )
      .subscribe(() => {
        this.unreadCount.set(0);
      });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  ngOnDestroy(): void {
    this.disconnect();
  }
}
