import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guard';
import { Shell } from './layout/shell';
import { AuthPage } from './features/auth/auth-page';
import { DashboardPage } from './features/dashboard/dashboard-page';
import { BudgetsPage } from './features/budgets/budgets-page';
import { RecordsPage } from './features/records/records-page';
import { GoalsPage } from './features/goals/goals-page';
import { ReportsPage } from './features/reports/reports-page';
import { SettingsPage } from './features/settings/settings-page';
import { NotificationsPage } from './features/notifications/notifications-page';
import { RecurringPage } from './features/recurring/recurring-page';
import { ExpensesPage } from './features/expenses/expenses-page';

export const routes: Routes = [
  { path: 'login', component: AuthPage, canActivate: [guestGuard], data: { mode: 'login' } },
  { path: 'register', component: AuthPage, canActivate: [guestGuard], data: { mode: 'register' } },
  { path: 'forgot-password', component: AuthPage, canActivate: [guestGuard], data: { mode: 'forgot' } },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', component: DashboardPage },
      { path: 'budgets', component: BudgetsPage },
      { path: 'expenses', component: ExpensesPage },
      { path: 'income', component: RecordsPage, data: { kind: 'income' } },
      { path: 'goals', component: GoalsPage },
      { path: 'recurring', component: RecurringPage },
      { path: 'reports', component: ReportsPage },
      { path: 'settings', component: SettingsPage },
      { path: 'notifications', component: NotificationsPage },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
