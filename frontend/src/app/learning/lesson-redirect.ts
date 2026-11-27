import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { Router } from '@angular/router';
import { LearningStore } from './learning-store';

/** `/learn/:courseId` → jump to where the learner left off (server-computed `resumeLessonId`). */
@Component({
  selector: 'app-lesson-redirect',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="skeleton" style="aspect-ratio: 16 / 9; border-radius: var(--radius)"></div>`,
})
export class LessonRedirect {
  private readonly store = inject(LearningStore);
  private readonly router = inject(Router);

  constructor() {
    effect(() => {
      const course = this.store.course();
      if (!course) {
        return;
      }
      const target = course.resumeLessonId ?? course.sections[0]?.lessons[0]?.id;
      if (target !== undefined) {
        void this.router.navigate(['/learn', course.id, 'lessons', target], { replaceUrl: true });
      }
    });
  }
}
