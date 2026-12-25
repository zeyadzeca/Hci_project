import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { Budget, Category } from '../../core/models';
import { EgpPipe } from '../../shared/money.pipe';
import { YearSelect } from '../../shared/year-select';
import { finalize } from 'rxjs';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

@Component({
  selector: 'app-budgets-page',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, EgpPipe, DecimalPipe, YearSelect],
  templateUrl: './budgets-page.html',
})
export class BudgetsPage {
  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);
  private fb = inject(FormBuilder);
  selectedMonth: number | null = null;
  selectedYear: number | null = null;
  readonly monthNames = MONTH_NAMES;
  budgets: Budget[] = [];
  categories: Category[] = [];
  error = '';
  loading = true;
  toast = '';
  modal = false;
  editing: Budget | null = null;
  busy = false;

  form = this.fb.nonNullable.group({
    category: ['', Validators.required],
    limit: [0, [Validators.required, Validators.min(0.01)]],
  });

  constructor() {
    this.api.categories().pipe(finalize(() => this.cdr.markForCheck()))
    .subscribe({ next: (c) => (this.categories = c.filter((x) => x.type === 'EXPENSE')) });
    // Start with the latest budgets across all periods; local selectors narrow the list.
    this.load();
  }

  onMonth(value: number | '') {
    this.selectedMonth = value === '' ? null : Number(value);
    this.load();
  }

  onYear(value: number | null) {
    this.selectedYear = value;
    this.load();
  }

  clearPeriod() {
    this.selectedMonth = null;
    this.selectedYear = null;
    this.load();
  }

  get periodLabel() {
    if (this.selectedMonth && this.selectedYear) return `${MONTH_NAMES[this.selectedMonth - 1]} ${this.selectedYear}`;
    if (this.selectedYear) return `Year ${this.selectedYear}`;
    if (this.selectedMonth) return `${MONTH_NAMES[this.selectedMonth - 1]} (all years)`;
    return 'All periods · newest budgets first';
  }

  // Budgets are created for a concrete month+year; fall back to the current month when the global period is partial.
  get createPeriod() {
    const now = new Date();
    return {
      month: this.selectedMonth ?? now.getMonth() + 1,
      year: this.selectedYear ?? now.getFullYear(),
    };
  }

  load() {
    this.loading = true;
    this.api.budgets({ month: this.selectedMonth ?? undefined, year: this.selectedYear ?? undefined }).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: (b) => {
        this.budgets = b;
        this.loading = false;
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not load budgets.';
        this.loading = false;
      },
    });
  }

  get totalBudget() {
    return this.budgets.reduce((s, x) => s + Number(x.limit), 0);
  }

  get totalSpent() {
    return this.budgets.reduce((s, x) => s + Number(x.spent), 0);
  }

pct(b: Budget) {
  return b.limit ? (Number(b.spent) / Number(b.limit)) * 100 : 0;
}

progressWidth(b: Budget) {
  return Math.min(100, this.pct(b));
}

  open(b?: Budget) {
    this.editing = b || null;
    this.error = '';
    this.form.reset({
      category: b?.category || this.categories[0]?.name || '',
      limit: b?.limit || 0,
    });

    this.modal = true;
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.busy = true;
    this.error = '';
    const v = this.form.getRawValue();
    this.api.saveBudget({ ...v, ...this.createPeriod }, this.editing?.id).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.busy = false;
        this.modal = false;
        this.load();
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.busy = false;
        this.error = e.error?.message || 'Could not save budget.';
        this.cdr.markForCheck();
      },
    });
  }

  remove(id: number) {
    if (!confirm('Delete this budget?')) return;

    this.api.deleteRecord('budgets', id).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => this.load(),
      error: (e) => {
        this.error = e.error?.message || 'Delete failed.';
        this.cdr.markForCheck();
      },
    });
  }
}
