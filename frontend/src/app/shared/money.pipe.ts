import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'egp', standalone: true })
export class EgpPipe implements PipeTransform {
  transform(value: number | string | null | undefined): string {
    return `${Number(value || 0).toLocaleString('en-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EGP`;
  }
}
