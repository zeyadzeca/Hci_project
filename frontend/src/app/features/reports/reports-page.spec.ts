import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { PeriodService } from '../../core/period.service';
import { ReportsPage } from './reports-page';

describe('ReportsPage', () => {
  function setup() {
    const calls: any[] = [];
    const api = {
      reportOverview: (q: any) => {
        calls.push(q);
        return of({ income: 1000, expenses: 250, net: 750, savingsRate: 75, label: 'Test' });
      },
      cashFlow: () => of([]),
      reportCategories: () => of([{ category: '<img src=x>', amount: 250 }]),
      budgetPerformance: () => of([]),
      reportSavings: () => of([]),
    };
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
    const page = TestBed.runInInjectionContext(() => new ReportsPage());
    return { page, calls };
  }

  it('loads report data from the API', () => {
    const { page } = setup();
    page.load();
    expect(page.loading).toBe(false);
    expect(page.overview.net).toBe(750);
    expect(page.error).toBe('');
  });

  it('sends the global period to report endpoints', () => {
    const { page, calls } = setup();
    const period = TestBed.inject(PeriodService);
    period.set(3, 2025);
    page.load();
    expect(calls.at(-1)).toEqual({ month: 3, year: 2025 });
  });

  it('custom from/to range overrides the global period', () => {
    const { page, calls } = setup();
    page.from = '2025-01-01';
    page.to = '2025-01-31';
    page.load();
    expect(calls.at(-1)).toEqual({ from: '2025-01-01', to: '2025-01-31' });
  });

  it('rejects an incomplete custom range', () => {
    const { page } = setup();
    page.from = '2025-01-01';
    page.load();
    expect(page.error).toContain('valid start and end date');
  });
});
