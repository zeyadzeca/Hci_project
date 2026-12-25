import { ChangeDetectorRef, Component, ElementRef, OnDestroy, ViewChild, effect, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Chart, DoughnutController, ArcElement, LineController, LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip, Legend } from 'chart.js';
import { ApiService } from '../../core/api.service';
import { PeriodService } from '../../core/period.service';
import { Budget, DashboardSummary, Goal } from '../../core/models';
import { EgpPipe } from '../../shared/money.pipe';
import { YearSelect } from '../../shared/year-select';
import { forkJoin } from 'rxjs';

Chart.register(DoughnutController, ArcElement, LineController, LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip, Legend);

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

interface TrendRow { label: string; year: number | null; month: number | null; day: number | null; income: number; expenses: number }

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [EgpPipe, DatePipe, FormsModule, RouterLink, YearSelect],
  templateUrl: './dashboard-page.html',
})
export class DashboardPage implements OnDestroy {
  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);
  periodService = inject(PeriodService);
  readonly period = this.periodService.period;
  readonly monthNames = MONTH_NAMES;
  private trendCanvas?: ElementRef<HTMLCanvasElement>;
  private spendCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('trendCanvas') set trendCanvasRef(ref: ElementRef<HTMLCanvasElement> | undefined) {
    this.trendCanvas = ref;
    if (ref && this.pendingTrend) this.drawTrend(this.pendingTrend);
  }
  @ViewChild('spendCanvas') set spendCanvasRef(ref: ElementRef<HTMLCanvasElement> | undefined) {
    this.spendCanvas = ref;
    if (ref && this.pendingSpend) this.drawSpend(this.pendingSpend);
  }
  loading = true;
  error = '';
  summary: DashboardSummary | null = null;
  recent: any[] = [];
  budgets: Budget[] = [];
  goals: Goal[] = [];
  private trend?: Chart;
  private spend?: Chart;
  private pendingTrend?: TrendRow[];
  private pendingSpend?: { category: string; amount: number }[];

  constructor() {
    effect(() => {
      this.period();
      this.load();
    });
  }

  onMonth(value: number | '') {
    this.periodService.set(value === '' ? null : Number(value), this.periodService.year);
  }

  onYear(value: number | null) {
    this.periodService.set(this.periodService.month, value);
  }

  load() {
    this.loading = true;
    this.error = '';
    this.cdr.markForCheck();
    const q = this.periodService.params();
    forkJoin({
      summary: this.api.summary(q),
      trends: this.api.trends(q),
      spending: this.api.spending(q),
      recent: this.api.recent(),
      budgets: this.api.budgets(q),
      goals: this.api.goals(),
    }).subscribe({
      next: (r) => {
        this.summary = r.summary;
        this.recent = r.recent;
        this.budgets = r.budgets;
        this.goals = r.goals.filter((x) => x.status !== 'COMPLETED');
        this.pendingTrend = r.trends;
        this.pendingSpend = r.spending;
        this.loading = false;
      
        this.cdr.markForCheck();
        requestAnimationFrame(() => {
          this.drawTrend(r.trends);
          this.drawSpend(r.spending);
        });
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not load dashboard.';
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  pct(spent: number, limit: number) {
    return limit ? Math.min(100, (spent / limit) * 100) : 0;
  }

  ngAfterViewInit() {
    if (this.pendingTrend) this.drawTrend(this.pendingTrend);
    if (this.pendingSpend) this.drawSpend(this.pendingSpend);
  }

  private drawTrend(rows: TrendRow[]) {
    const labels = rows.map((r) => r.label);
    this.trend?.destroy();
    if (!this.trendCanvas) {
      this.pendingTrend = rows;
      return;
    }
    this.trend = new Chart(this.trendCanvas.nativeElement, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: 'Income', data: rows.map((r) => r.income), borderColor: '#39aa89', backgroundColor: '#39aa8922', fill: true, tension: 0.35 },
          { label: 'Expenses', data: rows.map((r) => r.expenses), borderColor: '#343b4d', backgroundColor: '#343b4d11', fill: true, tension: 0.35 },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
    });
  }

  private drawSpend(rows: { category: string; amount: number }[]) {
    this.spend?.destroy();
    if (!this.spendCanvas) {
      this.pendingSpend = rows;
      return;
    }
    const colors = ['#254ab7', '#6687e9', '#9cb8f8', '#303746', '#dce3f4', '#39aa89'];
    this.spend = new Chart(this.spendCanvas.nativeElement, {
      type: 'doughnut',
      data: {
        labels: rows.map((r) => r.category),
        datasets: [{ data: rows.map((r) => r.amount), backgroundColor: colors }],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, cutout: '62%' },
    });
  }

  ngOnDestroy() {
    this.trend?.destroy();
    this.spend?.destroy();
  }
}
