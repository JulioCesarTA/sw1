import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { adminGuard } from './core/guards/admin.guard';
import { superAdminGuard } from './core/guards/superadmin.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login.component').then(m => m.LoginComponent)
  },
  {
    path: '',
    loadComponent: () => import('./layout/shell.component').then(m => m.ShellComponent),
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent)
      },
      {
        path: 'workflows',
        loadComponent: () => import('./features/workflows/workflow-list.component').then(m => m.WorkflowListComponent)
      },
      {
        path: 'companies',
        canActivate: [superAdminGuard],
        loadComponent: () => import('./features/companies/company-list.component').then(m => m.CompanyListComponent)
      },
      {
        path: 'departments',
        canActivate: [adminGuard],
        loadComponent: () => import('./features/departments/department-list.component').then(m => m.DepartmentListComponent)
      },
      {
        path: 'job-roles',
        canActivate: [adminGuard],
        loadComponent: () => import('./features/job-roles/job-role-list.component').then(m => m.JobRoleListComponent)
      },
      {
        path: 'workflows/:id/editor',
        loadComponent: () => import('./features/workflows/workflow-editor.component').then(m => m.WorkflowEditorComponent)
      },
      {
        path: 'procedures',
        loadComponent: () => import('./features/procedures/procedure-list.component').then(m => m.ProcedureListComponent)
      },
      {
        path: 'activities',
        loadComponent: () => import('./features/activities/activities.component').then(m => m.ActivitiesComponent)
      },
      {
        path: 'procedures/:id',
        loadComponent: () => import('./features/procedures/procedure-detail.component').then(m => m.ProcedureDetailComponent)
      },
      {
        path: 'users',
        canActivate: [adminGuard],
        loadComponent: () => import('./features/users/user-list.component').then(m => m.UserListComponent)
      },
      {
        path: 'notifications',
        loadComponent: () => import('./features/notifications/notification-list.component').then(m => m.NotificationListComponent)
      },
      {
        path: 'reports',
        canActivate: [adminGuard],
        loadComponent: () => import('./features/reports/reports.component').then(m => m.ReportsComponent)
      }
    ]
  },
  { path: '**', redirectTo: '' }
];
