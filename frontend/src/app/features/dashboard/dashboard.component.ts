import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

interface DashboardStats {
  totalProcedures: number;
  totalWorkflows: number;
  totalUsers: number;
  byStatus: Record<string, number>;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, MatCardModule, MatIconModule, MatButtonModule, MatProgressSpinnerModule],
  template: `
    <div class="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-6 py-6">
      <h2 class="text-3xl font-bold text-slate-900">Dashboard</h2>
      @if (loading()) {
        <div class="flex justify-center py-16"><mat-spinner /></div>
      } @else if (stats()) {
        <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <mat-card class="flex items-center gap-4 rounded-3xl p-5 shadow-sm">
            <mat-icon class="!h-10 !w-10 !text-[40px] text-indigo-500">description</mat-icon>
            <div>
              <p class="text-3xl font-bold text-slate-900">{{ stats()!.totalProcedures }}</p>
              <p class="text-sm text-slate-500">Total TrÃ¡mites</p>
            </div>
          </mat-card>
          <mat-card class="flex items-center gap-4 rounded-3xl p-5 shadow-sm">
            <mat-icon class="!h-10 !w-10 !text-[40px] text-blue-500">account_tree</mat-icon>
            <div>
              <p class="text-3xl font-bold text-slate-900">{{ stats()!.totalWorkflows }}</p>
              <p class="text-sm text-slate-500">Workflows</p>
            </div>
          </mat-card>
          <mat-card class="flex items-center gap-4 rounded-3xl p-5 shadow-sm">
            <mat-icon class="!h-10 !w-10 !text-[40px] text-emerald-500">check_circle</mat-icon>
            <div>
              <p class="text-3xl font-bold text-slate-900">{{ stats()!.byStatus['COMPLETED'] || 0 }}</p>
              <p class="text-sm text-slate-500">Completados</p>
            </div>
          </mat-card>
          <mat-card class="flex items-center gap-4 rounded-3xl p-5 shadow-sm">
            <mat-icon class="!h-10 !w-10 !text-[40px] text-amber-500">pending</mat-icon>
            <div>
              <p class="text-3xl font-bold text-slate-900">{{ stats()!.byStatus['PENDING'] || 0 }}</p>
              <p class="text-sm text-slate-500">Pendientes</p>
            </div>
          </mat-card>
        </div>

        <div class="rounded-3xl bg-white p-6 shadow-sm">
          <h3 class="mb-4 text-lg font-semibold text-slate-900">Estado de TrÃ¡mites</h3>
          <div class="flex flex-col gap-3">
            @for (entry of statusEntries(); track entry.key) {
              <div class="flex items-center gap-3">
                <span class="rounded-full px-3 py-1 text-xs font-semibold" [ngClass]="statusBadgeClass(entry.key)">{{ entry.key }}</span>
                <div class="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div class="h-full rounded-full transition-all duration-500" [ngClass]="statusBarClass(entry.key)"
                    [style.width.%]="(entry.value / (stats()!.totalProcedures || 1)) * 100"></div>
                </div>
                <span class="w-8 text-right text-sm font-semibold text-slate-900">{{ entry.value }}</span>
              </div>
            }
          </div>
        </div>

        <div class="rounded-3xl bg-white p-6 shadow-sm">
          <h3 class="mb-4 text-lg font-semibold text-slate-900">Acciones RÃ¡pidas</h3>
          <div class="flex flex-wrap gap-3">
            <button mat-flat-button color="primary" routerLink="/procedures">
              <mat-icon>add</mat-icon> Nuevo TrÃ¡mite
            </button>
            @if (auth.isAdmin()) {
              <button mat-stroked-button routerLink="/workflows">
                <mat-icon>account_tree</mat-icon> Gestionar Workflows
              </button>
              <button mat-stroked-button routerLink="/users">
                <mat-icon>people</mat-icon> Gestionar Usuarios
              </button>
            }
          </div>
        </div>
      }
    </div>
  `
})
export class DashboardComponent implements OnInit {
  private api = inject(ApiService);
  auth = inject(AuthService);

  stats = signal<DashboardStats | null>(null);
  loading = signal(true);

  statusEntries() {
    const s = this.stats();
    if (!s) return [];
    return Object.entries(s.byStatus).map(([key, value]) => ({ key, value }));
  }

  statusBadgeClass(status: string) {
    const classes: Record<string, string> = {
      PENDING: 'bg-amber-100 text-amber-800',
      IN_PROGRESS: 'bg-blue-100 text-blue-800',
      COMPLETED: 'bg-emerald-100 text-emerald-800',
      REJECTED: 'bg-rose-100 text-rose-800'
    };
    return classes[status] ?? 'bg-slate-100 text-slate-700';
  }

  statusBarClass(status: string) {
    const classes: Record<string, string> = {
      PENDING: 'bg-amber-500',
      IN_PROGRESS: 'bg-blue-500',
      COMPLETED: 'bg-emerald-500',
      REJECTED: 'bg-rose-500'
    };
    return classes[status] ?? 'bg-slate-400';
  }

  ngOnInit() {
    this.api.get<DashboardStats>('/reports/dashboard').subscribe({
      next: s => { this.stats.set(s); this.loading.set(false); },
      error: () => this.loading.set(false)
    });
  }
}
