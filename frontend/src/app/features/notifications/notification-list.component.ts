import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { NotificationService } from '../../core/services/notification.service';

@Component({
  selector: 'app-notification-list',
  standalone: true,
  imports: [CommonModule, MatCardModule, MatButtonModule, MatIconModule],
  template: `
    <div class="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-6 py-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-3xl font-bold text-slate-900">Notificaciones</h2>
        @if (ns.unreadCount() > 0) {
          <button mat-stroked-button (click)="ns.markAllRead()">
            <mat-icon>done_all</mat-icon> Marcar todas como leÃ­das
          </button>
        }
      </div>

      <div class="flex flex-col gap-3">
        @for (n of ns.notifications(); track n.id) {
          <mat-card class="cursor-pointer rounded-2xl p-4 shadow-sm transition hover:bg-slate-50"
            [class.border-l-4]="!n.isRead"
            [class.border-indigo-500]="!n.isRead"
            [class.bg-indigo-50]="!n.isRead"
            (click)="ns.markRead(n.id)">
            <div class="flex items-start gap-3">
              <div class="pt-1 text-indigo-500">
                <mat-icon>{{ n.isRead ? 'notifications_none' : 'notifications_active' }}</mat-icon>
              </div>
              <div class="flex-1">
                <p class="text-sm font-semibold text-slate-900">{{ n.title }}</p>
                <p class="mt-1 text-sm text-slate-600">{{ n.message }}</p>
                <p class="mt-2 text-xs text-slate-400">{{ n.createdAt | date:'dd/MM/yyyy HH:mm' }}</p>
              </div>
              @if (!n.isRead) {
                <div class="mt-1 h-2 w-2 rounded-full bg-indigo-500"></div>
              }
            </div>
          </mat-card>
        }
        @empty {
          <div class="rounded-3xl bg-white px-6 py-16 text-center shadow-sm">
            <mat-icon class="!h-12 !w-12 !text-[48px] text-slate-300">notifications_off</mat-icon>
            <p class="mt-3 text-slate-400">Sin notificaciones</p>
          </div>
        }
      </div>
    </div>
  `
})
export class NotificationListComponent {
  ns = inject(NotificationService);
}
