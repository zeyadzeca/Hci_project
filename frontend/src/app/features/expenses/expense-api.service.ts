import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { RecordItem, RecurringSchedule } from '../../core/models';

/** A category as returned by /api/expense-categories (includes ownership and usage). */
export interface ExpenseCategory {
  id: number;
  name: string;
  color: string | null;
  isSystem: boolean;
  expenseCount: number;
}

export interface ExpenseList {
  items: RecordItem[];
  total: number;
  sum: number;
  page: number;
  pageSize: number;
}

export interface ScheduleUpdate {
  name: string;
  category: string;
  amount: number;
  endDate: string | null;
}

/** All HTTP calls used by the Expenses page, in one injectable service. */
@Injectable({ providedIn: 'root' })
export class ExpenseApiService {
  private http = inject(HttpClient);
  private base = environment.apiUrl;

  // ---- expenses (CRUD, search, filters) ----
  list(q: Record<string, string | number>) {
    let params = new HttpParams();
    Object.entries(q).forEach(([k, v]) => {
      if (v !== '' && v !== null && v !== undefined) params = params.set(k, String(v));
    });
    return this.http.get<ExpenseList>(`${this.base}/expenses`, { params });
  }
  save(body: unknown, id?: number) {
    return id ? this.http.put(`${this.base}/expenses/${id}`, body) : this.http.post(`${this.base}/expenses`, body);
  }
  remove(id: number) {
    return this.http.delete(`${this.base}/expenses/${id}`);
  }

  // ---- expense categories ----
  categories() {
    return this.http.get<ExpenseCategory[]>(`${this.base}/expense-categories`);
  }
  createCategory(body: { name: string; color: string | null }) {
    return this.http.post<ExpenseCategory>(`${this.base}/expense-categories`, body);
  }
  updateCategory(id: number, body: { name: string; color: string | null }) {
    return this.http.put<ExpenseCategory>(`${this.base}/expense-categories/${id}`, body);
  }
  deleteCategory(id: number) {
    return this.http.delete<{ deleted: boolean; archived: boolean }>(`${this.base}/expense-categories/${id}`);
  }

  // ---- recurring expense schedules ----
  schedules() {
    return this.http.get<RecurringSchedule[]>(`${this.base}/recurring`);
  }
  addToRecurring(id: number, body: { frequency: string; endDate?: string | null }) {
    return this.http.post(`${this.base}/expenses/${id}/recurring`, body);
  }
  updateSchedule(id: number, body: ScheduleUpdate) {
    return this.http.put(`${this.base}/recurring/expenses/${id}`, body);
  }
  setScheduleActive(id: number, active: boolean) {
    return this.http.patch(`${this.base}/recurring/expenses/${id}`, { active });
  }
}