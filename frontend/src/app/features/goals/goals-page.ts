import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { PeriodService } from '../../core/period.service';
import { Goal } from '../../core/models';
import { EgpPipe } from '../../shared/money.pipe';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-goals-page',
  standalone: true,
  imports: [ReactiveFormsModule, EgpPipe, DatePipe, DecimalPipe],
  templateUrl: './goals-page.html',
})
export class GoalsPage {
  private cdr = inject(ChangeDetectorRef);
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  periodService = inject(PeriodService);
  goals: Goal[] = [];
  history: any[] = [];
  error = '';
  loading = true;
  toast = '';
  modal = false;
  contributeOpen = false;
  historyOpen = false;
  editing: Goal | null = null;
  active: Goal | null = null;
  busy = false;
  form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    target: [0, [Validators.required, Validators.min(0.01)]],
    deadline: [''],
    description: [''],
  });
  contrib = this.fb.nonNullable.group({
    amount: [0, [Validators.required, Validators.min(0.01)]],
    date: [new Date().toISOString().slice(0, 10)],
    note: [''],
  });

  constructor() {
    this.load();
  }

  load() {
    this.api.goals().pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: (g) => {
        this.goals = g;
        this.loading = false;
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not load goals.';
        this.loading = false;
      },
    });
  }

  get totalSaved() {
    return this.goals.reduce((s, x) => s + Number(x.saved), 0);
  }
  get totalTarget() {
    return this.goals.reduce((s, x) => s + Number(x.target), 0);
  }
  pct(g: Goal) {
    return g.target ? Math.min(100, (Number(g.saved) / Number(g.target)) * 100) : 0;
  }

  open(g?: Goal) {
    this.editing = g || null;
    this.form.reset({ name: g?.name || '', target: g?.target || 0, deadline: g?.deadline ? String(g.deadline).slice(0, 10) : '', description: g?.description || '' });
    this.modal = true;
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy = true;
    this.api.saveGoal(this.form.getRawValue(), this.editing?.id).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.busy = false;
        this.modal = false;
        this.load();
      },
      error: (e) => {
        this.busy = false;
        this.error = e.error?.message || 'Could not save goal.';
      },
    });
  }

  remove(id: number) {
    if (!confirm('Delete this goal and its contributions?')) return;
    this.api.deleteRecord('goals', id).pipe(finalize(() => this.cdr.markForCheck())).subscribe({ next: () => this.load() });
  }

  openContribute(g: Goal) {
    this.active = g;
    this.contrib.reset({ amount: 0, date: this.periodService.defaultDate(), note: '' });
    this.contributeOpen = true;
  }

  saveContribute() {
    if (!this.active || this.contrib.invalid) return;
    this.busy = true;
    this.api.contribute(this.active.id, this.contrib.getRawValue()).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.busy = false;
        this.contributeOpen = false;
        this.load();
      },
      error: (e) => {
        this.busy = false;
        this.error = e.error?.message || 'Contribution failed.';
      },
    });
  }

  showHistory(g: Goal) {
    this.active = g;
    this.api.contributions(g.id, {}).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: (rows) => {
        this.history = rows;
        this.historyOpen = true;
      },
    });
  }
}
