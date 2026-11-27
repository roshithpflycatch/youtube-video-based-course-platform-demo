import { ChangeDetectionStrategy, Component, effect, inject, input, untracked } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Icon } from '../shared/icon';
import { CourseSidebar } from './course-sidebar';
import { LearningStore } from './learning-store';

/**
 * Frame of the learning experience: loads the course once and shows the lesson (router outlet)
 * next to the course outline. The store lives here, so switching lessons never reloads the course.
 */
@Component({
  selector: 'app-learn-shell',
  imports: [RouterOutlet, RouterLink, CourseSidebar, Icon],
  providers: [LearningStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (store.status()) {
      @case ('ready') {
        <div class="learn container">
          <main class="main"><router-outlet /></main>
          <aside class="side">
            @if (store.course(); as course) {
              <app-course-sidebar [course]="course" [currentLessonId]="store.currentLessonId()" />
            }
          </aside>
        </div>
      }
      @case ('error') {
        <div class="container state">
          <div class="card box">
            <app-icon name="alert" [size]="32" />
            <h1>{{ store.error()?.notEnrolled ? 'You are not enrolled yet' : 'Could not open the course' }}</h1>
            <p>{{ store.error()?.message }}</p>
            <div class="actions">
              @if (store.error()?.notEnrolled) {
                <a class="btn btn-primary" [routerLink]="['/courses', courseId()]">View course &amp; enrol</a>
              } @else {
                <button type="button" class="btn btn-primary" (click)="reload()">Try again</button>
              }
              <a class="btn btn-outline" routerLink="/courses">All courses</a>
            </div>
          </div>
        </div>
      }
      @default {
        <div class="learn container" aria-busy="true">
          <div class="main">
            <div class="skeleton video"></div>
            <div class="skeleton line"></div>
            <div class="skeleton line short"></div>
          </div>
          <div class="side"><div class="skeleton panel"></div></div>
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .learn {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 380px;
      gap: 24px;
      align-items: start;
      padding-block: 24px 48px;
    }
    .main {
      min-width: 0;
    }
    .side {
      position: sticky;
      top: calc(var(--header-h) + 16px);
      max-height: calc(100vh - var(--header-h) - 32px);
      display: flex;
    }
    .side app-course-sidebar {
      width: 100%;
      max-height: inherit;
      display: flex;
    }
    .skeleton.video {
      aspect-ratio: 16 / 9;
      border-radius: var(--radius);
    }
    .skeleton.line {
      height: 22px;
      margin-top: 18px;
    }
    .skeleton.line.short {
      width: 55%;
    }
    .skeleton.panel {
      height: 420px;
      width: 100%;
      border-radius: var(--radius);
    }
    .state {
      padding-block: 64px;
    }
    .box {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      max-width: 520px;
      margin-inline: auto;
      padding: 36px 28px;
      text-align: center;
    }
    .box p {
      color: var(--c-muted);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 10px;
      margin-top: 8px;
    }
    @media (max-width: 1024px) {
      .learn {
        grid-template-columns: minmax(0, 1fr);
        padding-block: 16px 40px;
      }
      .side {
        position: static;
        max-height: none;
      }
      .side app-course-sidebar {
        max-height: none;
      }
    }
    @media (max-width: 640px) {
      .learn {
        padding-inline: 12px;
        gap: 18px;
      }
    }
  `,
})
export class LearnShell {
  readonly courseId = input.required<string>();
  protected readonly store = inject(LearningStore);

  constructor() {
    effect(() => {
      const id = Number(this.courseId());
      untracked(() => this.store.load(id));
    });
  }

  protected reload(): void {
    this.store.load(Number(this.courseId()));
  }
}
