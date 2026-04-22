import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ApiService } from '../../core/services/api.service';

interface DashboardStats {
  totalProcedures: number;
  totalWorkflows: number;
  totalUsers: number;
  byStatus: Record<string, number>;
  byWorkflow: Record<string, number>;
}

interface WorkflowReport { workflowId: string; workflowName: string; total: number; }

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule, MatCardModule, MatIconModule, MatButtonModule, MatProgressSpinnerModule],
  template: `
    <div class="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-6 py-6">
      <h2 class="text-3xl font-bold text-slate-900">Reportes</h2>
      @if (loading()) {
        <div class="flex justify-center py-16"><mat-spinner /></div>
      } @else {
        <div class="grid gap-4 xl:grid-cols-2">
          <mat-card class="rounded-3xl p-5 shadow-sm">
            <h3 class="mb-4 text-lg font-semibold text-slate-900">Resumen General</h3>
            <div class="flex flex-wrap gap-6">
              <div class="text-center">
                <span class="block text-4xl font-bold text-indigo-600">{{ stats()?.totalProcedures }}</span>
                <span class="text-sm text-slate-500">TrÃ¡mites</span>
              </div>
              <div class="text-center">
                <span class="block text-4xl font-bold text-indigo-600">{{ stats()?.totalWorkflows }}</span>
                <span class="text-sm text-slate-500">Workflows</span>
              </div>
              <div class="text-center">
                <span class="block text-4xl font-bold text-indigo-600">{{ stats()?.totalUsers }}</span>
                <span class="text-sm text-slate-500">Usuarios</span>
              </div>
            </div>
          </mat-card>

          <mat-card class="rounded-3xl p-5 shadow-sm">
            <h3 class="mb-4 text-lg font-semibold text-slate-900">TrÃ¡mites por Estado</h3>
            @for (entry of statusEntries(); track entry.key) {
              <div class="mb-3 flex items-center gap-3">
                <span class="rounded-full px-3 py-1 text-xs font-semibold" [ngClass]="statusBadgeClass(entry.key)">{{ entry.key }}</span>
                <div class="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div class="h-full rounded-full" [ngClass]="statusBarClass(entry.key)"
                    [style.width.%]="(entry.value / (stats()?.totalProcedures || 1)) * 100">
                  </div>
                </div>
                <span class="w-6 text-right text-sm font-semibold text-slate-900">{{ entry.value }}</span>
              </div>
            }
          </mat-card>

          <mat-card class="rounded-3xl p-5 shadow-sm xl:col-span-2">
            <h3 class="mb-4 text-lg font-semibold text-slate-900">TrÃ¡mites por Workflow</h3>
            <div class="overflow-x-auto">
              <table class="min-w-full text-sm">
                <thead class="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr><th class="px-4 py-3">Workflow</th><th class="px-4 py-3">Total</th><th class="px-4 py-3">% del total</th></tr>
                </thead>
                <tbody>
                  @for (r of byWorkflow(); track r.workflowId) {
                    <tr class="border-t border-slate-100">
                      <td class="px-4 py-3">{{ r.workflowName }}</td>
                      <td class="px-4 py-3">{{ r.total }}</td>
                      <td class="px-4 py-3">{{ ((r.total / (stats()?.totalProcedures || 1)) * 100).toFixed(1) }}%</td>
                    </tr>
                  }
                  @empty {
                    <tr><td colspan="3" class="px-4 py-8 text-center text-slate-400">Sin datos</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </mat-card>
        </div>
      }
    </div>
  `
})
export class ReportsComponent implements OnInit {
  private api = inject(ApiService);
  stats = signal<DashboardStats | null>(null);
  byWorkflow = signal<WorkflowReport[]>([]);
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
    this.api.get<DashboardStats>('/reports/dashboard').subscribe(s => this.stats.set(s));
    this.api.get<WorkflowReport[]>('/reports/by-workflow').subscribe({
      next: r => { this.byWorkflow.set(r); this.loading.set(false); },
      error: () => this.loading.set(false)
    });
  }
}
