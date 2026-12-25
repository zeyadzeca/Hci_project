import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ExpenseApiService } from './expense-api.service';
import { ExpensesPage } from './expenses-page';

describe('ExpensesPage', () => {
  const rows = [
    { id: 1, name: 'Groceries', category: 'Food', amount: 250.5, date: '2026-12-10', note: '', recurring: false },
    { id: 2, name: 'Rent', category: 'Housing', amount: 5000, date: '2026-12-01', note: '', recurring: true },
  ];
  const categories = [
    { id: 1, name: 'Food', color: '#F59E0B', isSystem: true, expenseCount: 1 },
    { id: 9, name: 'Coffee', color: '#112233', isSystem: false, expenseCount: 0 },
  ];
  const schedules = [
    { id: 4, kind: 'expenses', name: 'Rent', category: 'Housing', amount: 5000, frequency: 'MONTHLY', interval: 1, startDate: '2026-12-01', nextOccurrence: '2027-01-01', active: true },
    { id: 5, kind: 'income', name: 'Salary', category: 'Salary', amount: 9000, frequency: 'MONTHLY', interval: 1, startDate: '2026-12-01', nextOccurrence: '2027-01-01', active: true },
  ];

  function setup(overrides: Record<string, unknown> = {}) {
    const api = {
      list: vi.fn(() => of({ items: rows, total: 2, sum: 5250.5, page: 1, pageSize: 10 })),
      categories: vi.fn(() => of(categories)),
      schedules: vi.fn(() => of(schedules)),
      save: vi.fn(() => of({ id: 3 })),
      remove: vi.fn(() => of({})),
      createCategory: vi.fn(() => of(categories[1])),
      updateCategory: vi.fn(() => of(categories[1])),
      deleteCategory: vi.fn(() => of({ deleted: false, archived: true })),
      updateSchedule: vi.fn(() => of({})),
      setScheduleActive: vi.fn(() => of({})),
        ...overrides,
    };
    TestBed.configureTestingModule({ providers: [{ provide: ExpenseApiService, useValue: api }] });
    const page = TestBed.runInInjectionContext(() => new ExpensesPage());
    page.ngOnInit();
    return { page, api };
  }

  beforeEach(() => {
    (globalThis as any).confirm = () => true;
  });

  it('loads expenses, categories and only expense schedules', () => {
    const { page } = setup();
    expect(page.items.length).toBe(2);
    expect(page.sum).toBe(5250.5);
    expect(page.categories.length).toBe(2);
    expect(page.schedules.map((s) => s.name)).toEqual(['Rent']);
  });

  it('sends the filters to the API and resets to page 1', () => {
    const { page, api } = setup();
    page.page = 3;
    page.filters.patchValue({ search: 'rent', category: 'Housing', from: '2026-12-01', to: '2026-12-31' });
    page.applyFilters();
    expect(page.page).toBe(1);
    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'rent', category: 'Housing', from: '2026-12-01', to: '2026-12-31', page: 1 }));
    expect(page.hasFilters).toBe(true);
  });

  it('does not call the API when the date range is reversed', () => {
    const { page, api } = setup();
    api.list.mockClear();
    page.filters.patchValue({ from: '2026-12-31', to: '2026-12-01' });
    page.applyFilters();
    expect(api.list).not.toHaveBeenCalled();
    expect(page.error).toMatch(/From/);
  });

  it('validates the expense form before saving', () => {
    const { page, api } = setup();
    page.openExpense();
    page.form.patchValue({ name: '', amount: 0 });
    page.saveExpense();
    expect(api.save).not.toHaveBeenCalled();
    page.form.patchValue({ name: 'Taxi', category: 'Food', amount: 12.345 });
    page.saveExpense();
    expect(api.save).not.toHaveBeenCalled(); // more than two decimals
  });

  it('saves a valid expense, including the recurring option', () => {
    const { page, api } = setup();
    page.openExpense();
    page.form.patchValue({ name: 'Gym', category: 'Food', amount: 300, date: '2026-12-14', recurring: true, frequency: 'MONTHLY' });
    page.saveExpense();
    expect(api.save).toHaveBeenCalledWith(expect.objectContaining({ name: 'Gym', recurring: true, frequency: 'MONTHLY' }), undefined);
    expect(page.expenseModal).toBe(false);
    expect(page.toast).toBe('Expense added');
  });

  it('rejects a recurring end date before the start date', () => {
    const { page, api } = setup();
    page.openExpense();
    page.form.patchValue({ name: 'Gym', category: 'Food', amount: 300, date: '2026-12-14', recurring: true, endDate: '2026-12-01' });
    page.saveExpense();
    expect(api.save).not.toHaveBeenCalled();
    expect(page.modalError).toMatch(/end date/i);
  });

  it('shows the server message when saving fails', () => {
    const { page } = setup({ save: vi.fn(() => throwError(() => ({ error: { message: 'Invalid category for this transaction.' } }))) });
    page.openExpense();
    page.form.patchValue({ name: 'Gym', category: 'Food', amount: 300 });
    page.saveExpense();
    expect(page.modalError).toBe('Invalid category for this transaction.');
    expect(page.busy).toBe(false);
  });

  it('adds, renames and archives categories', () => {
    const { page, api } = setup();
    page.openCategories();
    page.saveCategory(); // empty name
    expect(api.createCategory).not.toHaveBeenCalled();
    page.categoryForm.patchValue({ name: 'Coffee', color: '#112233' });
    page.saveCategory();
    expect(api.createCategory).toHaveBeenCalledWith({ name: 'Coffee', color: '#112233' });

    page.editCategory(categories[1]);
    page.categoryForm.patchValue({ name: 'Cafe' });
    page.saveCategory();
    expect(api.updateCategory).toHaveBeenCalledWith(9, { name: 'Cafe', color: '#112233' });

    page.removeCategory(categories[1]);
    expect(api.deleteCategory).toHaveBeenCalledWith(9);
    expect(page.toast).toBe('Category deleted');
  });

  it('edits a recurring schedule and sends a null end date when empty', () => {
    const { page, api } = setup();
    page.openSchedule(page.schedules[0]);
    page.scheduleForm.patchValue({ amount: 5200, endDate: '' });
    page.saveSchedule();
    expect(api.updateSchedule).toHaveBeenCalledWith(4, { name: 'Rent', category: 'Housing', amount: 5200, endDate: null });
    expect(page.scheduleModal).toBe(false);
  });

  it('pauses a schedule', () => {
    const { page, api } = setup();
    const s = page.schedules[0];
    page.toggleSchedule(s);
    expect(api.setScheduleActive).toHaveBeenCalledWith(4, false);
    expect(s.active).toBe(false);
  });

  it('steps back a page when the last row of a page is deleted', () => {
    let call = 0;
    const list = vi.fn(() => (call++ === 0 ? of({ items: rows, total: 11, sum: 1, page: 2, pageSize: 10 }) : of({ items: rows, total: 10, sum: 1, page: 1, pageSize: 10 })));
    const { page } = setup({ list });
    page.page = 2;
    list.mockImplementationOnce(() => of({ items: [], total: 10, sum: 0, page: 2, pageSize: 10 }));
    page.load();
    expect(page.page).toBe(1);
  });
});