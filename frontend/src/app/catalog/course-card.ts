import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DurationPipe } from '../core/format-time';
import { CourseSummary } from '../core/models';
import { Icon } from '../shared/icon';
import { ProgressBar } from '../shared/progress-bar';

/** Catalogue tile. Enrolled courses link straight into the learning view and show progress. */
@Component({
  selector: 'app-course-card',
  imports: [RouterLink, Icon, ProgressBar, DurationPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="card tile" [routerLink]="link()">
      <div class="thumb">
        @if (course().thumbnail && !imageFailed()) {
          <img [src]="course().thumbnail" alt="" loading="lazy" (error)="imageFailed.set(true)" />
        } @else {
          <div class="fallback"><app-icon name="cap" [size]="40" /></div>
        }
        @if (course().enrolled && course().progressPercent >= 100) {
          <span class="badge"><app-icon name="check" [size]="14" /> Completed</span>
        }
      </div>

      <div class="body">
        <h3>{{ course().title }}</h3>
        <p class="desc">{{ course().description }}</p>

        <p class="meta">
          <span><app-icon name="list" [size]="14" /> {{ course().lessonCount }} lessons</span>
          <span><app-icon name="clock" [size]="14" /> {{ course().totalDurationSeconds | duration }}</span>
        </p>

        @if (course().enrolled) {
          <div class="progress">
            <app-progress-bar [value]="course().progressPercent" [label]="course().title + ' progress'" />
            <span class="pct">{{ course().progressPercent }}%</span>
          </div>
        }

        <span class="cta">{{ cta() }} <app-icon name="arrow-right" [size]="16" /></span>
      </div>
    </a>
  `,
  styles: `
    :host {
      display: block;
    }
    .tile {
      display: flex;
      flex-direction: column;
      height: 100%;
      overflow: hidden;
      color: inherit;
      transition: transform 0.15s, box-shadow 0.15s;
    }
    .tile:hover {
      transform: translateY(-3px);
      box-shadow: var(--shadow);
      text-decoration: none;
    }
    .thumb {
      position: relative;
      aspect-ratio: 16 / 9;
      background: var(--c-surface-2);
    }
    img,
    .fallback {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .fallback {
      display: grid;
      place-items: center;
      color: var(--c-primary);
      background: var(--c-primary-soft);
    }
    .badge {
      position: absolute;
      top: 10px;
      left: 10px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 10px;
      border-radius: 999px;
      background: var(--c-success);
      color: #fff;
      font-size: 12px;
      font-weight: 700;
    }
    .body {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 10px;
      padding: 16px 18px 18px;
    }
    h3 {
      font-size: 17px;
    }
    .desc {
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
      color: var(--c-muted);
      font-size: 14px;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 16px;
      color: var(--c-muted);
      font-size: 13px;
    }
    .meta span {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .progress {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .progress app-progress-bar {
      flex: 1;
    }
    .pct {
      font-size: 13px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .cta {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin-top: auto;
      padding-top: 4px;
      color: var(--c-primary);
      font-weight: 700;
    }
  `,
})
export class CourseCard {
  readonly course = input.required<CourseSummary>();
  protected readonly imageFailed = signal(false);

  protected readonly link = computed(() =>
    this.course().enrolled ? ['/learn', this.course().id] : ['/courses', this.course().id],
  );

  protected readonly cta = computed(() => {
    const c = this.course();
    if (!c.enrolled) {
      return 'View course';
    }
    if (c.progressPercent >= 100) {
      return 'Review course';
    }
    return c.completedLessons > 0 || c.progressPercent > 0 ? 'Continue learning' : 'Start learning';
  });
}
