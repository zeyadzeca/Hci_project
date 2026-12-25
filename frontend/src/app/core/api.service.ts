import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Budget, Category, DashboardSummary, Goal, NotificationItem, RecordItem, RecurringSchedule, User } from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private base = environment.apiUrl;

  private params(q: Record<string, string | number | undefined>) {
    let p = new HttpParams();
    Object.entries(q).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') p = p.set(k, String(v));
    });
    return p;
  }

  categories() {
    return this.http.get<Category[]>(`${this.base}/categories`);
  }
  summary(q: Record<string, string | number | undefined>) {
    return this.http.get<DashboardSummary>(`${this.base}/dashboard/summary`, { params: this.params(q) });
  }
  trends(q: Record<string, string | number | undefined>) {
    return this.http.get<{ label: string; year: number | null; month: number | null; day: number | null; income: number; expenses: number }[]>(`${this.base}/dashboard/trends`, {
      params: this.params(q),
    });
  }
  spending(q: Record<string, string | number | undefined>) {
    return this.http.get<{ category: string; amount: number }[]>(`${this.base}/dashboard/spending-by-category`, {
      params: this.params(q),
    });
  }
  recent(q: Record<string, string | number | undefined> = {}) {
    return this.http.get<any[]>(`${this.base}/dashboard/recent-transactions`, { params: this.params(q) });
  }
  listRecords(kind: 'expenses' | 'income', q: Record<string, string | number | undefined>) {
    return this.http.get<{ items: RecordItem[]; total: number; sum: number; page: number; pageSize: number }>(`${this.base}/${kind}`, {
      params: this.params(q),
    });
  }
  saveRecord(kind: 'expenses' | 'income', body: any, id?: number) {
    return id ? this.http.put(`${this.base}/${kind}/${id}`, body) : this.http.post(`${this.base}/${kind}`, body);
  }
  deleteRecord(kind: 'expenses' | 'income' | 'budgets' | 'goals', id: number) {
    return this.http.delete(`${this.base}/${kind}/${id}`);
  }
  recurring(q: Record<string, string | number | undefined> = {}) {
    return this.http.get<RecurringSchedule[]>(`${this.base}/recurring`, { params: this.params(q) });
  }
  addIncomeToRecurring(id: number, body: { frequency: string; endDate?: string | null }) {
    return this.http.post(`${this.base}/income/${id}/recurring`, body);
  }
  setRecurringActive(schedule: RecurringSchedule, active: boolean) {
    return this.http.patch(`${this.base}/recurring/${schedule.kind}/${schedule.id}`, { active });
  }
  updateRecurring(schedule: RecurringSchedule, body: { name: string; amount: number; frequency: string; nextOccurrence: string; endDate?: string | null }) {
    return this.http.put(`${this.base}/recurring/${schedule.kind}/${schedule.id}`, body);
  }
  exportReport(format: 'csv' | 'html', q: Record<string, string | number | undefined>) {
    return this.http.get(`${this.base}/reports/export.${format}`, { params: this.params(q), responseType: 'blob' });
  }
  budgets(q: Record<string, string | number | undefined>) {
    return this.http.get<Budget[]>(`${this.base}/budgets`, { params: this.params(q) });
  }
  saveBudget(body: any, id?: number) {
    return id ? this.http.put(`${this.base}/budgets/${id}`, body) : this.http.post(`${this.base}/budgets`, body);
  }
  goals() {
    return this.http.get<Goal[]>(`${this.base}/goals`);
  }
  saveGoal(body: any, id?: number) {
    return id ? this.http.put(`${this.base}/goals/${id}`, body) : this.http.post(`${this.base}/goals`, body);
  }
  contribute(id: number, body: { amount: number; date: string; note?: string }) {
    return this.http.post(`${this.base}/goals/${id}/contributions`, body);
  }
  contributions(id: number, q: Record<string, string | number | undefined> = {}) {
    return this.http.get<any[]>(`${this.base}/goals/${id}/contributions`, { params: this.params(q) });
  }
  reportOverview(q: Record<string, string | number | undefined>) {
    return this.http.get<any>(`${this.base}/reports/overview`, { params: this.params(q) });
  }
  cashFlow(q: Record<string, string | number | undefined>) {
    return this.http.get<any[]>(`${this.base}/reports/cash-flow`, { params: this.params(q) });
  }
  reportCategories(q: Record<string, string | number | undefined>) {
    return this.http.get<any[]>(`${this.base}/reports/categories`, { params: this.params(q) });
  }
  budgetPerformance(q: Record<string, string | number | undefined>) {
    return this.http.get<any[]>(`${this.base}/reports/budget-performance`, { params: this.params(q) });
  }
  reportSavings() {
    return this.http.get<any[]>(`${this.base}/reports/savings`);
  }
  profile() {
    return this.http.get<User>(`${this.base}/settings/profile`);
  }
  updateProfile(body: any) {
    return this.http.put(`${this.base}/settings/profile`, body);
  }
  updatePassword(body: { currentPassword: string; newPassword: string }) {
    return this.http.put(`${this.base}/settings/password`, body);
  }
  updatePreferences(body: any) {
    return this.http.put(`${this.base}/settings/preferences`, body);
  }
  notifications() {
    return this.http.get<{ items: NotificationItem[]; unread: number }>(`${this.base}/notifications`);
  }
  markRead(id: number) {
    return this.http.patch(`${this.base}/notifications/${id}/read`, {});
  }
  markAll() {
    return this.http.patch(`${this.base}/notifications/read-all`, {});
  }
  deleteNotification(id: number) {
    return this.http.delete(`${this.base}/notifications/${id}`);
  }
}
