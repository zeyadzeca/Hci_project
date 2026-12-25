import { Component, ElementRef, EventEmitter, Input, Output, inject } from '@angular/core';

const MAX_BACK_YEARS = 10;

/**
 * Searchable year picker. Emits null for "Any year".
 * Range: currentYear - 10 .. currentYear + 1 (computed from system date).
 */
@Component({
  selector: 'app-year-select',
  standalone: true,
  template: `
    <span class="year-select" [class.open]="open" (focusout)="onFocusOut($event)">
      <input
        type="text"
        inputmode="numeric"
        role="combobox"
        aria-expanded="{{ open }}"
        [attr.aria-label]="ariaLabel"
        [placeholder]="placeholder"
        [value]="text"
        (input)="onInput($event)"
        (focus)="openList()"
        (keydown.escape)="close()"
        (keydown.enter)="pickFirst($event)"
      />
      @if (open) {
        <ul class="year-menu" role="listbox">
          <li role="option" [attr.aria-selected]="value === null" (mousedown)="$event.preventDefault(); choose(null)">{{ placeholder }}</li>
          @for (y of filtered; track y) {
            <li role="option" [attr.aria-selected]="value === y" (mousedown)="$event.preventDefault(); choose(y)">{{ y }}</li>
          } @empty {
            <li class="year-empty">No matching year</li>
          }
        </ul>
      }
    </span>
  `,
  styles: [`
    .year-select { position: relative; display: inline-block; min-width: 130px; }
    .year-select input { width: 100%; border: 1px solid #e7eaf1; border-radius: 9px; padding: 11px 13px; outline: none; background: #fff; }
    .year-select input:focus { border-color: #6f8ce0; }
    .year-menu { position: absolute; z-index: 30; top: calc(100% + 4px); left: 0; right: 0; margin: 0; padding: 4px; list-style: none; background: #fff; border: 1px solid #e4e8f0; border-radius: 10px; box-shadow: 0 12px 30px #101a3530; max-height: 220px; overflow: auto; }
    .year-menu li { padding: 8px 10px; border-radius: 7px; font-size: 12px; color: #3c465c; cursor: pointer; }
    .year-menu li:hover { background: #eef2fc; }
    .year-menu li[aria-selected='true'] { background: #e6edff; color: #2347a8; font-weight: 700; }
    .year-empty { color: #9aa2af; cursor: default; }
    .year-empty:hover { background: none; }
  `],
})
export class YearSelect {
  private host = inject(ElementRef);
  @Input() value: number | null = null;
  @Input() placeholder = 'Any year';
  @Input() ariaLabel = 'Year';
  @Output() valueChange = new EventEmitter<number | null>();

  open = false;
  text = '';
  private query = '';
  private readonly allYears: number[];

  constructor() {
    const now = new Date().getFullYear();
    this.allYears = Array.from({ length: MAX_BACK_YEARS + 2 }, (_, i) => now - MAX_BACK_YEARS + i);
  }

  get filtered(): number[] {
    if (!this.query) return this.allYears;
    return this.allYears.filter((y) => String(y).includes(this.query));
  }

  ngOnChanges() {
    this.text = this.value === null ? '' : String(this.value);
  }

  onInput(event: Event) {
    this.query = (event.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 4);
    this.text = this.query;
    this.open = true;
  }

  openList() {
    this.query = '';
    this.text = this.value === null ? '' : String(this.value);
    this.open = true;
  }

  close() {
    this.open = false;
    this.query = '';
    this.text = this.value === null ? '' : String(this.value);
  }

  onFocusOut(event: FocusEvent) {
    if (!this.host.nativeElement.contains(event.relatedTarget)) this.close();
  }

  choose(year: number | null) {
    this.value = year;
    this.valueChange.emit(year);
    this.close();
  }

  pickFirst(event: Event) {
    event.preventDefault();
    if (!this.query) {
      this.close();
      return;
    }
    const first = this.filtered[0];
    if (first !== undefined) this.choose(first);
    else this.close();
  }
}
