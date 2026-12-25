import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { ApiService } from '../core/api.service';
import { PeriodService } from '../core/period.service';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.html',
})
export class Shell implements OnInit, OnDestroy {
  auth = inject(AuthService);
  private api = inject(ApiService);
  private router = inject(Router);
  private navSub?: Subscription;
  private refreshTimer?: ReturnType<typeof setInterval>;
  private notificationChangeHandler = () => this.refreshUnread();
  periodService = inject(PeriodService);
  unread = 0;
  pages = [
    { path: '/dashboard', label: 'Dashboard', icon: '▦' },
    { path: '/budgets', label: 'Budgets', icon: '▣' },
    { path: '/expenses', label: 'Expenses', icon: '↓' },
    { path: '/income', label: 'Income', icon: '↑' },
    { path: '/goals', label: 'Goals', icon: '◎' },
    { path: '/recurring', label: 'Recurring', icon: '↻' },
    { path: '/reports', label: 'Reports', icon: '▥' },
    { path: '/settings', label: 'Settings', icon: '⚙' },
    { path: '/notifications', label: 'Notifications', icon: '♧' },
  ];

  ngOnInit() {
    if (!this.auth.user) this.auth.me().subscribe({ error: () => this.auth.logout() });
    this.refreshUnread();
    window.addEventListener('finora:notifications-changed', this.notificationChangeHandler);
    this.navSub = this.router.events.pipe(filter((event) => event instanceof NavigationEnd)).subscribe(() => this.refreshUnread());
    this.refreshTimer = setInterval(() => this.refreshUnread(), 30000);
  }

  private refreshUnread() {
    this.api.notifications().subscribe({
      next: (r) => (this.unread = Number(r.unread) || 0),
      error: () => (this.unread = 0),
    });
  }

  ngOnDestroy() {
    this.navSub?.unsubscribe();
    window.removeEventListener('finora:notifications-changed', this.notificationChangeHandler);
    if (this.refreshTimer) clearInterval(this.refreshTimer);
  }
}
