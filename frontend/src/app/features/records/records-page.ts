import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { PeriodService } from '../../core/period.service';
import { Category, RecordItem } from '../../core/models';
import { EgpPipe } from '../../shared/money.pipe';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-records-page',
  standalone: true,
  imports: [ReactiveFormsModule, EgpPipe, DatePipe],
  templateUrl: './records-page.html',
  styles: [`
    .records-table .table-head,
    .records-table .table-row {
      grid-template-columns: minmax(210px, 2fr) minmax(100px, 1.2fr) minmax(95px, 1fr) minmax(115px, 1fr) minmax(220px, auto);
    }
    .income-row-actions { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:5px; min-width:0; }
    .income-row-actions button {
      border:1px solid #e8ebf2; background:#fff; border-radius:7px;
      padding:6px 8px; color:#6d7789; font-size:10px; white-space:nowrap;
      cursor:pointer;
    }
    .income-row-actions button:hover { border-color:#3158c5; color:#3158c5; }
    .add-recurring-btn { border:1px solid #cbd8ff; color:#2855bd; background:#fff; border-radius:8px; padding:7px 9px; cursor:pointer; }
    .recurring-badge { display:inline-flex; align-items:center; padding:7px 9px; border-radius:8px; background:#e8f7ef; color:#21845b; font-size:12px; font-weight:600; white-space:nowrap; }
    @media (max-width: 1100px) {
      .records-table { overflow-x:auto; }
      .records-table .table-head, .records-table .table-row { min-width:900px; }
    }
  `],
})
export class RecordsPage {
  private cdr = inject(ChangeDetectorRef);
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  periodService = inject(PeriodService);
  kind: 'expenses' | 'income' = 'expenses';
  private kindReady = false;
  items: RecordItem[] = [];
  categories: Category[] = [];
  total = 0;
  sum = 0;
  page = 1;
  pageSize = 10;
  loading = false;
  error = '';
  toast = '';
  modal = false;
  recurringModal = false;
  recurringTarget: RecordItem | null = null;
  recurringBusy = false;
  recurringError = '';
  recurringForm = this.fb.nonNullable.group({ frequency: ['MONTHLY'], endDate: [''] });
  editing: RecordItem | null = null;
  busy = false;
  private lastKey = '';
  filters = this.fb.nonNullable.group({ search: ['', Validators.maxLength(150)], category: [''], from: [''], to: [''], sort: ['date'], direction: ['DESC'] });
  form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(150)]],
    category: ['', Validators.required],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    date: [new Date().toISOString().slice(0, 10), Validators.required],
    note: ['', Validators.maxLength(1000)],
    recurring: [false],
    frequency: ['MONTHLY'],
    endDate: [''],
  });

  constructor() {
    this.route.data.subscribe((d) => {
      this.kind = d['kind'];
      this.kindReady = true;
      this.page = 1;
      this.api.categories().pipe(finalize(() => this.cdr.markForCheck())).subscribe({ next: (c) => (this.categories = c.filter((x) => x.type === (this.kind === 'income' ? 'INCOME' : 'EXPENSE'))) });
      this.load();
    });
  }

  get title() {
    return this.kind === 'income' ? 'Income' : 'Expenses';
  }

  // Explicit from/to fields narrow the all-time recent transaction list.
  get customRange() {
    const f = this.filters.getRawValue();
    return !!(f.from || f.to);
  }

  get hasFilters() {
    const f = this.filters.getRawValue();
    return !!(f.search || f.category || f.from || f.to);
  }

  clearFilters() {
    this.filters.reset({ search: '', category: '', from: '', to: '', sort: 'date', direction: 'DESC' });
    this.page = 1;
    this.lastKey = '';
    this.load();
  }

  clearDateRange() {
    this.filters.patchValue({ from: '', to: '' });
    this.page = 1;
    this.load();
  }

  private query() {
    const f = this.filters.getRawValue();
    // Open on the latest records across all dates. Only explicit date filters narrow the list.
    return { ...f, page: this.page, pageSize: this.pageSize };
  }

  load() {
    const q = this.query();
    const key = JSON.stringify({ kind: this.kind, ...q });
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.loading = true;
    this.error = '';
    this.api.listRecords(this.kind, q).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: (r) => {
        this.items = r.items;
        this.total = r.total;
        this.sum = Number(r.sum);
        this.loading = false;
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not load records.';
        this.loading = false;
        this.lastKey = '';
      },
    });
  }

  open(item?: RecordItem) {
    this.editing = item || null;
    this.form.reset({
      name: item?.name || '',
      category: item?.category || this.categories[0]?.name || '',
      amount: item?.amount || 0,
      date: item?.date ? String(item.date).slice(0, 10) : this.periodService.defaultDate(),
      note: item?.note || '',
      recurring: false,
      frequency: 'MONTHLY',
      endDate: '',
    });
    this.modal = true;
  }

  addToRecurring(item: RecordItem) {
    if (this.kind !== 'income' || item.recurring) return;
    this.recurringTarget = item;
    this.recurringError = '';
    this.recurringForm.reset({ frequency: 'MONTHLY', endDate: '' });
    this.recurringModal = true;
  }

  saveRecurring() {
    const item = this.recurringTarget;
    if (!item || this.kind !== 'income') return;
    const value = this.recurringForm.getRawValue();
    if (value.endDate && value.endDate < String(item.date).slice(0, 10)) {
      this.recurringError = 'The end date must not be before the income date.';
      return;
    }
    this.recurringBusy = true;
    this.recurringError = '';
    this.api.addIncomeToRecurring(item.id, {
      frequency: value.frequency,
      endDate: value.endDate || null,
    }).pipe(finalize(() => {
      this.recurringBusy = false;
      this.cdr.markForCheck();
    })).subscribe({
      next: () => {
        // Update the row immediately; no page refresh is required.
        this.items = this.items.map((row) => row.id === item.id ? { ...row, recurring: true } : row);
        this.recurringModal = false;
        this.recurringTarget = null;
        this.toast = 'Income added to recurring';
      },
      error: (e) => {
        this.recurringError = e.error?.message || 'Could not create recurring income schedule.';
      },
    });
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    if (v.recurring && v.endDate && v.endDate < v.date) {
      this.error = 'The recurring end date must not be before its start date.';
      return;
    }
    this.busy = true;
    this.error = '';
    this.api.saveRecord(this.kind, v, this.editing?.id).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.busy = false;
        this.modal = false;
        this.toast = 'Saved';
        this.lastKey = '';
        this.load();
      },
      error: (e) => {
        this.busy = false;
        this.error = e.error?.message || 'Could not save.';
      },
    });
  }

  remove(id: number) {
    if (!confirm('Delete this item? This action cannot be undone.')) return;
    this.api.deleteRecord(this.kind, id).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.lastKey = '';
        this.load();
      },
      error: (e) => (this.error = e.error?.message || 'Delete failed.'),
    });
  }
}
