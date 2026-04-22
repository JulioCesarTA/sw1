import { Injectable, inject, signal } from '@angular/core';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { ApiService } from './api.service';

export interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  relatedId?: string;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private auth = inject(AuthService);
  private api = inject(ApiService);
  private client: Client | null = null;

  notifications = signal<Notification[]>([]);
  unreadCount = signal(0);

  connect() {
    const token = localStorage.getItem('accessToken');
    if (!token) return;
    this.client = new Client({
      webSocketFactory: () => new SockJS(environment.wsUrl),
      connectHeaders: { Authorization: `Bearer ${token}` },
      reconnectDelay: 5000,
      onConnect: () => {
        const userId = this.auth.user()?.id;
        if (!userId) return;
        this.client!.subscribe(`/user/${userId}/queue/notifications`, msg => {
          const data = JSON.parse(msg.body);
          if (data.type === 'NEW_NOTIFICATION') {
            this.notifications.update(list => [data.notification, ...list]);
            this.unreadCount.update(c => c + 1);
          }
        });
      }
    });
    this.client.activate();
  }

  disconnect() {
    this.client?.deactivate();
    this.client = null;
  }

  loadNotifications() {
    this.api.get<Notification[]>('/notifications').subscribe(list => {
      this.notifications.set(list);
    });
    this.api.get<{ unread: number }>('/notifications/stats').subscribe(s => {
      this.unreadCount.set(s.unread);
    });
  }

  markRead(id: string) {
    this.api.patch(`/notifications/${id}/read`, {}).subscribe(() => {
      this.notifications.update(list => list.map(n => n.id === id ? { ...n, isRead: true } : n));
      this.unreadCount.update(c => Math.max(0, c - 1));
    });
  }

  markAllRead() {
    this.api.post('/notifications/read-all', {}).subscribe(() => {
      this.notifications.update(list => list.map(n => ({ ...n, isRead: true })));
      this.unreadCount.set(0);
    });
  }
}
