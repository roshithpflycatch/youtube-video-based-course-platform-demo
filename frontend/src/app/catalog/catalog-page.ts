import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CourseApi } from '../core/course-api';
import { errorMessage } from '../core/http-error';
import { CourseSummary } from '../core/models';
import { Icon } from '../shared/icon';
import { CourseCard } from './course-card';

@Component({
  selector: 'app-catalog-page',
  imports: [CourseCard, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="container page">
      <header class="hero">
        <h1>Learn something new today</h1>
        <p>Pick a course, watch any lesson in any order, and pick up exactly where you left off – on any device.</p>
      </header>

      @if (error(); as message) {
        <div class="alert" role="alert">
          <app-icon name="alert" [size]="18" />
          <span>{{ message }}</span>
          <button type="button" class="btn btn-outline retry" (click)="load()">Try again</button>
        </div>
      } @else if (courses() === null) {
        <div class="grid" aria-busy="true">
          @for (n of [1, 2, 3]; track n) {
            <div class="skeleton tile"></div>
          }
        </div>
      } @else {
        @if (mine().length) {
          <section aria-labelledby="mine-h">
            <h2 id="mine-h">Continue learning</h2>
            <div class="grid">
              @for (course of mine(); track course.id) {
                <app-course-card [course]="course" />
              }
            </div>
          </section>
        }

        <section aria-labelledby="all-h">
          <h2 id="all-h">{{ mine().length ? 'Explore more courses' : 'All courses' }}</h2>
          @if (others().length) {
            <div class="grid">
              @for (course of others(); track course.id) {
                <app-course-card [course]="course" />
              }
            </div>
          } @else {
            <p class="empty">You are enrolled in every available course. Nice work!</p>
          }
        </section>
      }
    </div>
  `,
  styles: `
    .page {
      padding-block: 36px 64px;
      display: flex;
      flex-direction: column;
      gap: 36px;
    }
    .hero h1 {
      font-size: clamp(26px, 4vw, 38px);
      letter-spacing: -0.02em;
    }
    .hero p {
      margin-top: 8px;
      max-width: 60ch;
      color: var(--c-muted);
      font-size: 17px;
    }
    h2 {
      margin-bottom: 16px;
      font-size: 20px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
      gap: 22px;
    }
    .tile {
      height: 340px;
      border-radius: var(--radius);
    }
    .empty {
      color: var(--c-muted);
    }
    .alert {
      align-items: center;
    }
    .retry {
      margin-left: auto;
      min-height: 34px;
    }
  `,
})
export class CatalogPage {
  private readonly api = inject(CourseApi);

  protected readonly courses = signal<CourseSummary[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly mine = computed(() => (this.courses() ?? []).filter((c) => c.enrolled));
  protected readonly others = computed(() => (this.courses() ?? []).filter((c) => !c.enrolled));

  constructor() {
    this.load();
  }

  protected load(): void {
    this.error.set(null);
    this.api.courses().subscribe({
      next: (list) => this.courses.set(list),
      error: (err: unknown) => this.error.set(errorMessage(err, 'We could not load the courses.')),
    });
  }
}
