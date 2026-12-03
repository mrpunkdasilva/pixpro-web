import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

@Component({
  selector: 'ds-pagination',
  standalone: true,
  templateUrl: './pagination.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaginationComponent {
  readonly currentPage = input<number>(1);
  readonly totalPages = input<number>(1);
  readonly siblingCount = input<number>(1);
  readonly pageChange = output<number>();

  readonly pages = computed<(number | -1)[]>(() => {
    const total = this.totalPages();
    const current = this.currentPage();
    const siblings = this.siblingCount();
    if (total <= 0) {
      return [];
    }
    const totalNumbers = siblings * 2 + 5;
    if (total <= totalNumbers) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const left = Math.max(current - siblings, 2);
    const right = Math.min(current + siblings, total - 1);
    const result: (number | -1)[] = [1];
    if (left > 2) {
      result.push(-1);
    }
    for (let i = left; i <= right; i++) {
      result.push(i);
    }
    if (right < total - 1) {
      result.push(-1);
    }
    result.push(total);
    return result;
  });

  goTo(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.currentPage()) {
      return;
    }
    this.pageChange.emit(page);
  }
}
