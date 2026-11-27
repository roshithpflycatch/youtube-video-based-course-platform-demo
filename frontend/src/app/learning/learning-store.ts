import { Injectable, computed, inject, signal } from '@angular/core';
import { EMPTY, Observable, catchError, concatMap, from, of, switchMap, tap, toArray } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { CourseApi } from '../core/course-api';
import { errorMessage, problemCode } from '../core/http-error';
import { LearningCourse, LearningLesson, ProgressUpdateResponse } from '../core/models';
import { PendingProgressStore } from './pending-progress-store';
import { isPermanentFailure } from './progress-tracker';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * State of one course-learning session (provided by the learn shell, so every course gets a
 * fresh instance). Holds the course tree with live progress and the current lesson.
 */
@Injectable()
export class LearningStore {
  private readonly api = inject(CourseApi);
  private readonly auth = inject(AuthService);
  private readonly pending = inject(PendingProgressStore);

  readonly course = signal<LearningCourse | null>(null);
  readonly status = signal<LoadStatus>('idle');
  readonly error = signal<{ message: string; notEnrolled: boolean } | null>(null);
  readonly currentLessonId = signal<number | null>(null);
  /** Set right before an approved auto-advance; the next lesson view consumes it once. */
  private autoplayRequested = false;

  readonly sections = computed(() => this.course()?.sections ?? []);
  readonly lessons = computed(() => this.sections().flatMap((s) => s.lessons));
  readonly progress = computed(() => this.course()?.progress ?? null);
  readonly courseCompleted = computed(() => this.progress()?.completed ?? false);

  private readonly currentIndex = computed(() => {
    const id = this.currentLessonId();
    return this.lessons().findIndex((l) => l.id === id);
  });
  readonly currentLesson = computed<LearningLesson | null>(() => this.lessons()[this.currentIndex()] ?? null);
  readonly previousLesson = computed<LearningLesson | null>(() => {
    const i = this.currentIndex();
    return i > 0 ? this.lessons()[i - 1] : null;
  });
  readonly nextLesson = computed<LearningLesson | null>(() => {
    const i = this.currentIndex();
    return i >= 0 ? (this.lessons()[i + 1] ?? null) : null;
  });
  readonly currentSection = computed(() => {
    const id = this.currentLesson()?.sectionId;
    return this.sections().find((s) => s.id === id) ?? null;
  });
  /** 1-based position of the current lesson in the whole course. */
  readonly currentNumber = computed(() => this.currentIndex() + 1);

  /** Loads the course (after delivering any progress parked offline by an earlier session). */
  load(courseId: number): void {
    this.status.set('loading');
    this.error.set(null);
    this.recoverPendingProgress()
      .pipe(switchMap(() => this.api.learn(courseId)))
      .subscribe({
        next: (course) => {
          this.course.set(course);
          this.status.set('ready');
        },
        error: (err: unknown) => {
          this.error.set({
            message: errorMessage(err, 'We could not load this course.'),
            notEnrolled: problemCode(err) === 'NOT_ENROLLED',
          });
          this.status.set('error');
        },
      });
  }

  select(lessonId: number | null): void {
    this.currentLessonId.set(lessonId);
  }

  requestAutoplay(): void {
    this.autoplayRequested = true;
  }

  consumeAutoplay(): boolean {
    const value = this.autoplayRequested;
    this.autoplayRequested = false;
    return value;
  }

  /** Merge a heartbeat response into the course tree. */
  applyUpdate(response: ProgressUpdateResponse): void {
    const course = this.course();
    if (!course) {
      return;
    }
    const p = response.progress;
    this.course.set({
      ...course,
      progress: response.courseProgress,
      sections: course.sections.map((section) => ({
        ...section,
        lessons: section.lessons.map((lesson) =>
          lesson.id === p.lessonId
            ? {
                ...lesson,
                status: p.status,
                lastWatchedPosition: p.lastWatchedPosition,
                watchedDuration: p.watchedDuration,
                completionPercentage: p.completionPercentage,
                completedAt: p.completedAt,
                lastWatchedAt: p.lastWatchedAt,
              }
            : lesson,
        ),
      })),
    });
  }

  private recoverPendingProgress(): Observable<unknown> {
    const user = this.auth.user();
    if (!user) {
      return of(null);
    }
    return from(this.pending.all(user.id)).pipe(
      concatMap((entry) =>
        this.api
          .send(entry.lessonId, {
            position: entry.position,
            watchedDelta: entry.watchedDelta,
            duration: entry.duration > 0 ? entry.duration : undefined,
            ended: entry.ended || undefined,
          })
          .pipe(
            tap(() => this.pending.remove(user.id, entry.lessonId)),
            catchError((err: unknown) => {
              if (isPermanentFailure(err)) {
                this.pending.remove(user.id, entry.lessonId);
              }
              return EMPTY;
            }),
          ),
      ),
      toArray(),
    );
  }
}
