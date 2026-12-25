import { DatePipe, TitleCasePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RecordItem, RecurringSchedule } from '../../core/models';
import { EgpPipe } from '../../shared/money.pipe';
import { ExpenseApiService, ExpenseCategory } from './expense-api.service';
import { finalize } from 'rxjs';

type Preset = 'month' | '30days' | 'year';

function iso(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

@Component({
  selector: 'app-expenses-page',
  standalone: true,
  imports: [ReactiveFormsModule, DatePipe, TitleCasePipe, EgpPipe],
  templateUrl: './expenses-page.html',
  styleUrl: './expenses-page.scss',
})
export class ExpensesPage implements OnInit {
  private api = inject(ExpenseApiService);
  private fb = inject(FormBuilder);
  private cdr = inject(ChangeDetectorRef);

  // ----- state -----
  items: RecordItem[] = [];
  categories: ExpenseCategory[] = [];
  schedules: RecurringSchedule[] = [];
  total = 0;
  sum = 0;
  page = 1;
  pageSize = 10;
  loading = false;
  error = '';
  toast = '';

  // which dialog is open
  expenseModal = false;
  categoryModal = false;
  scheduleModal = false;
  recurringModal = false;
  recurringTarget: RecordItem | null = null;
  editing: RecordItem | null = null;
  editingSchedule: RecurringSchedule | null = null;
  editingCategory: ExpenseCategory | null = null;
  busy = false;
  modalError = '';

  // ----- forms -----
  filters = this.fb.nonNullable.group({
    search: ['', Validators.maxLength(150)],
    category: [''],
    from: [''],
    to: [''],
    sort: ['date'],
    direction: ['DESC'],
  });

  form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(150)]],
    category: ['', Validators.required],
    amount: [0, [Validators.required, Validators.min(0.01), Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
    date: [iso(new Date()), Validators.required],
    note: ['', Validators.maxLength(1000)],
    recurring: [false],
    frequency: ['MONTHLY'],
    endDate: [''],
  });

  categoryForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(80)]],
    color: ['#4f46e5'],
  });

  scheduleForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(150)]],
    category: ['', Validators.required],
    amount: [0, [Validators.required, Validators.min(0.01), Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
    endDate: [''],
  });

  recurringForm = this.fb.nonNullable.group({ frequency: ['MONTHLY'], endDate: [''] });

  ngOnInit() {
    this.loadCategories();
    this.load();
    this.loadSchedules();
  }

  // ===================== expenses table =====================
  load() {
    const f = this.filters.getRawValue();
    if (f.from && f.to && f.from > f.to) {
      this.error = 'The "From" date must not be after the "To" date.';
      return;
    }
    this.loading = true;
    this.error = '';
    this.api.list({ ...f, page: this.page, pageSize: this.pageSize }).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: (r) => {
        // If the last row of a page was deleted, step back one page.
        if (r.items.length === 0 && r.total > 0 && this.page > 1) {
          this.page -= 1;
          this.load();
          return;
        }
        this.items = r.items;
        this.total = r.total;
        this.sum = Number(r.sum);
        this.loading = false;
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not load expenses.';
        this.loading = false;
      },
    });
  }

  applyFilters() {
    this.page = 1;
    this.load();
  }

  clearFilters() {
    this.filters.reset({ search: '', category: '', from: '', to: '', sort: 'date', direction: 'DESC' });
    this.applyFilters();
  }

  get hasFilters(): boolean {
    const f = this.filters.getRawValue();
    return !!(f.search || f.category || f.from || f.to);
  }

  preset(kind: Preset) {
    const now = new Date();
    let from: Date;
    if (kind === 'month') from = new Date(now.getFullYear(), now.getMonth(), 1);
    else if (kind === 'year') from = new Date(now.getFullYear(), 0, 1);
    else {
      from = new Date(now);
      from.setDate(from.getDate() - 29);
    }
    this.filters.patchValue({ from: iso(from), to: iso(now) });
    this.applyFilters();
  }

  goTo(page: number) {
    this.page = page;
    this.load();
  }

  // ===================== add / edit / delete expense =====================
  openExpense(item?: RecordItem) {
    this.editing = item || null;
    this.modalError = '';
    this.form.reset({
      name: item?.name || '',
      category: item?.category || this.categories[0]?.name || '',
      amount: item?.amount || 0,
      date: item?.date ? String(item.date).slice(0, 10) : iso(new Date()),
      note: item?.note || '',
      recurring: false,
      frequency: 'MONTHLY',
      endDate: '',
    });
    this.expenseModal = true;
  }

  saveExpense() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    if (v.recurring && v.endDate && v.endDate < v.date) {
      this.modalError = 'The recurring end date must not be before the start date.';
      return;
    }
    this.busy = true;
    this.modalError = '';
    this.api.save(v, this.editing?.id).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.busy = false;
        this.expenseModal = false;
        this.flash(this.editing ? 'Expense updated' : 'Expense added');
        this.load();
        if (v.recurring) this.loadSchedules();
      },
      error: (e) => {
        this.busy = false;
        this.modalError = e.error?.message || 'Could not save the expense.';
      },
    });
  }

  addToRecurring(item: RecordItem) {
    this.recurringTarget = item;
    this.recurringForm.reset({ frequency: 'MONTHLY', endDate: '' });
    this.modalError = '';
    this.recurringModal = true;
  }

  saveRecurring() {
    const item = this.recurringTarget;
    if (!item) return;
    const value = this.recurringForm.getRawValue();
    if (value.endDate && value.endDate < String(item.date).slice(0, 10)) {
      this.modalError = 'End date must be on or after the expense date.';
      return;
    }
    this.busy = true;
    this.modalError = '';
    this.api.addToRecurring(item.id, { frequency: value.frequency, endDate: value.endDate || null })
      .pipe(finalize(() => this.cdr.markForCheck()))
      .subscribe({
        next: () => {
          // Update the row immediately, then refresh from the server.
          this.items = this.items.map((x) => x.id === item.id ? { ...x, recurring: true } : x);
          this.recurringModal = false;
          this.recurringTarget = null;
          this.busy = false;
          this.flash('Expense added to recurring');
          this.load();
          this.loadSchedules();
        },
        error: (e) => {
          this.busy = false;
          this.modalError = e.error?.message || 'Could not create recurring schedule.';
        },
      });
  }

  removeExpense(item: RecordItem) {
    if (!confirm(`Delete "${item.name}"? This cannot be undone.`)) return;
    this.api.remove(item.id).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.flash('Expense deleted');
        this.load();
      },
      error: (e) => (this.error = e.error?.message || 'Delete failed.'),
    });
  }

  // ===================== categories =====================
  loadCategories() {
    this.api.categories().pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: (c) => (this.categories = c),
      error: (e) => (this.error = e.error?.message || 'Could not load categories.'),
    });
  }

  openCategories() {
    this.editingCategory = null;
    this.modalError = '';
    this.categoryForm.reset({ name: '', color: '#4f46e5' });
    this.categoryModal = true;
  }

  editCategory(c: ExpenseCategory) {
    this.editingCategory = c;
    this.modalError = '';
    this.categoryForm.reset({ name: c.name, color: c.color || '#4f46e5' });
  }

  cancelCategoryEdit() {
    this.editingCategory = null;
    this.categoryForm.reset({ name: '', color: '#4f46e5' });
  }

  saveCategory() {
    this.categoryForm.markAllAsTouched();
    if (this.categoryForm.invalid) return;
    const body = this.categoryForm.getRawValue();
    this.busy = true;
    this.modalError = '';
    const request = this.editingCategory
      ? this.api.updateCategory(this.editingCategory.id, body)
      : this.api.createCategory(body);
    request.pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.busy = false;
        this.flash(this.editingCategory ? 'Category updated' : 'Category added');
        this.cancelCategoryEdit();
        this.loadCategories();
        this.load(); // names or colors in the table may have changed
        this.loadSchedules();
      },
      error: (e) => {
        this.busy = false;
        this.modalError = e.error?.message || 'Could not save the category.';
      },
    });
  }

  removeCategory(c: ExpenseCategory) {
    const used = c.expenseCount > 0 ? ` It is used by ${c.expenseCount} expense(s), which keep their category name.` : '';
    if (!confirm(`Delete the category "${c.name}"?${used}`)) return;
    this.api.deleteCategory(c.id).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: (r) => {
        this.flash('Category deleted');
        if (this.filters.controls.category.value === c.name) this.filters.patchValue({ category: '' });
        this.loadCategories();
        this.load();
      },
      error: (e) => (this.modalError = e.error?.message || 'Could not delete the category.'),
    });
  }

  // ===================== recurring schedules =====================
  loadSchedules() {
    this.api.schedules().pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: (s) => (this.schedules = s.filter((x) => x.kind === 'expenses')),
      error: (e) => (this.error = e.error?.message || 'Could not load recurring expenses.'),
    });
  }

  toggleSchedule(s: RecurringSchedule) {
    this.api.setScheduleActive(s.id, !s.active).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        s.active = !s.active;
        this.flash(s.active ? 'Schedule resumed' : 'Schedule paused');
      },
      error: (e) => (this.error = e.error?.message || 'Could not update the schedule.'),
    });
  }


  openSchedule(s: RecurringSchedule) {
    this.editingSchedule = s;
    this.modalError = '';
    this.scheduleForm.reset({
      name: s.name,
      category: s.category,
      amount: s.amount,
      endDate: s.endDate ? String(s.endDate).slice(0, 10) : '',
    });
    this.scheduleModal = true;
  }

  saveSchedule() {
    this.scheduleForm.markAllAsTouched();
    if (this.scheduleForm.invalid || !this.editingSchedule) return;
    const v = this.scheduleForm.getRawValue();
    this.busy = true;
    this.modalError = '';
    this.api.updateSchedule(this.editingSchedule.id, { ...v, endDate: v.endDate || null }).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.busy = false;
        this.scheduleModal = false;
        this.flash('Schedule updated');
        this.loadSchedules();
      },
      error: (e) => {
        this.busy = false;
        this.modalError = e.error?.message || 'Could not update the schedule.';
      },
    });
  }

  // ===================== helpers =====================
  colorOf(name: string): string {
    return this.categories.find((c) => c.name === name)?.color || '#94a3b8';
  }

  private flash(message: string) {
    this.toast = message;
  }
}
