import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { finalize } from 'rxjs';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../core/api.service';
import { NotificationItem } from '../../core/models';

@Component({
  selector: 'app-notifications-page',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './notifications-page.html',
})
export class NotificationsPage {
  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);
  items: NotificationItem[] = [];
  error = '';
  loading = true;
  toast = '';

  get hasUnread(): boolean { return this.items.some((n) => !n.isRead); }

  constructor() {
    this.load();
  }

  load() {
    this.loading = true;
    this.error = '';
    this.api.notifications().pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: (r) => {
        this.items = Array.isArray(r.items) ? r.items : [];
        this.loading = false;
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not load notifications.';
        this.loading = false;
      },
    });
  }

  mark(n: NotificationItem) {
    if (n.isRead) return;
    this.api.markRead(n.id).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => { n.isRead = true; window.dispatchEvent(new Event('finora:notifications-changed')); },
      error: (e) => { this.error = e.error?.message || 'Could not mark notification as read.'; },
    });
  }

  markAll() {
    this.error = '';
    this.api.markAll().pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.items = this.items.map((n) => ({ ...n, isRead: true }));
        window.dispatchEvent(new Event('finora:notifications-changed'));
        this.toast = 'All notifications marked as read';
      },
      error: (e) => { this.error = e.error?.message || 'Could not mark all notifications as read.'; },
    });
  }

  remove(id: number) {
    this.api.deleteNotification(id).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => { window.dispatchEvent(new Event('finora:notifications-changed')); this.load(); },
      error: (e) => { this.error = e.error?.message || 'Could not delete notification.'; },
    });
  }
}
