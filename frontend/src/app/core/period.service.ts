import { Injectable, signal } from '@angular/core';

export interface Period {
  month: number | null;
  year: number | null;
}

const STORAGE_KEY = 'finora_period';
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function currentPeriod(): Period {
  const now = new Date();
  return { month: now.getMonth() + 1, year: now.getFullYear() };
}

function load(): Period {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return currentPeriod();
    const p = JSON.parse(raw) as Period;
    const month = p.month === null || p.month === undefined ? null : Number(p.month);
    const year = p.year === null || p.year === undefined ? null : Number(p.year);
    if ((month !== null && (month < 1 || month > 12)) || (year !== null && (year < 2000 || year > 2100))) return currentPeriod();
    return { month, year };
  } catch {
    return currentPeriod();
  }
}

@Injectable({ providedIn: 'root' })
export class PeriodService {
  private state = signal<Period>(load());
  readonly period = this.state.asReadonly();

  set(month: number | null, year: number | null) {
    const next = {
      month: month === null || month === undefined ? null : Number(month),
      year: year === null || year === undefined ? null : Number(year),
    };
    if ((next.month !== null && (next.month < 1 || next.month > 12)) || (next.year !== null && (next.year < 2000 || next.year > 2100))) return;
    const cur = this.state();
    if (cur.month === next.month && cur.year === next.year) return;
    this.state.set(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch { /* storage unavailable */ }
  }

  // All time: no month/year restriction.
  reset() {
    this.set(null, null);
  }

  // Query params for API calls; absent keys mean "no restriction".
  params(): { month?: number; year?: number } {
    const p = this.state();
    return { ...(p.month ? { month: p.month } : {}), ...(p.year ? { year: p.year } : {}) };
  }

  get month(): number | null {
    return this.state().month;
  }
  get year(): number | null {
    return this.state().year;
  }

  label(): string {
    const p = this.state();
    if (p.month && p.year) return `${MONTH_NAMES[p.month - 1]} ${p.year}`;
    if (p.year) return `Year ${p.year}`;
    if (p.month) return `${MONTH_NAMES[p.month - 1]} (all years)`;
    return 'All time';
  }

  // Sensible default transaction date inside the selected period.
  defaultDate(): string {
    const p = this.state();
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const d = now.getDate();
    const iso = (yy: number, mm: number, dd: number) => `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    if (p.month && p.year) {
      if (p.month === m && p.year === y) return iso(y, m, d);
      const last = new Date(Date.UTC(p.year, p.month, 0)).getUTCDate();
      return iso(p.year, p.month, Math.min(d, last));
    }
    if (p.year) {
      if (p.year === y) return iso(y, m, d);
      return iso(p.year, m, Math.min(d, new Date(Date.UTC(p.year, m, 0)).getUTCDate()));
    }
    if (p.month) {
      if (p.month === m) return iso(y, m, d);
      const last = new Date(Date.UTC(y, p.month, 0)).getUTCDate();
      return iso(y, p.month, Math.min(d, last));
    }
    return iso(y, m, d);
  }
}
