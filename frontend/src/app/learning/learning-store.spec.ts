import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../auth/auth.service';
import { CourseApi } from '../core/course-api';
import { course, response } from '../testing/fixtures';
import { LearningStore } from './learning-store';

describe('LearningStore', () => {
  const api = { learn: vi.fn(), send: vi.fn() };
  let store: LearningStore;

  beforeEach(() => {
    localStorage.clear();
    api.learn.mockReset().mockReturnValue(of(course()));
    api.send.mockReset();
    TestBed.configureTestingModule({
      providers: [
        LearningStore,
        { provide: CourseApi, useValue: api },
        { provide: AuthService, useValue: { user: signal({ id: 1, email: 'a@b.c', displayName: 'A' }) } },
      ],
    });
    store = TestBed.inject(LearningStore);
  });

  it('loads the course and derives lesson navigation', () => {
    store.load(1);
    expect(store.status()).toBe('ready');
    expect(store.lessons().map((l) => l.id)).toEqual([1, 2, 3]);

    store.select(2);
    expect(store.currentLesson()?.id).toBe(2);
    expect(store.previousLesson()?.id).toBe(1);
    expect(store.nextLesson()?.id).toBe(3);
    expect(store.currentSection()?.title).toBe('Basics');
    expect(store.currentNumber()).toBe(2);

    store.select(1);
    expect(store.previousLesson()).toBeNull();
    store.select(3);
    expect(store.nextLesson()).toBeNull();
  });

  it('reports an enrolment problem separately from other load errors', () => {
    api.learn.mockReturnValue(
      throwError(() => ({ status: 403, error: { code: 'NOT_ENROLLED', detail: 'Not enrolled' } })),
    );
    store.load(1);
    expect(store.status()).toBe('error');
    expect(store.error()?.message).toBeTruthy();
  });

  it('merges heartbeat responses into the tree and the overall progress', () => {
    store.load(1);
    store.applyUpdate(response(2, { progress: { ...response(2).progress, completionPercentage: 55, lastWatchedPosition: 330 } }));

    const l2 = store.lessons().find((l) => l.id === 2)!;
    expect(l2.completionPercentage).toBe(55);
    expect(l2.lastWatchedPosition).toBe(330);
    expect(api.learn).toHaveBeenCalledTimes(1); // no reload for an ordinary heartbeat
  });

  it('marks a lesson completed and updates the course percentage, without reloading', () => {
    store.load(1);
    store.applyUpdate(
      response(2, {
        newlyCompleted: true,
        nextLessonId: 3,
        progress: { ...response(2).progress, status: 'COMPLETED', completionPercentage: 100, completedAt: '2026-01-03T00:00:00Z' },
        courseProgress: { completedLessons: 2, totalLessons: 3, percent: 67, completed: false },
      }),
    );

    expect(store.progress()?.percent).toBe(67);
    expect(store.lessons().find((l) => l.id === 2)?.status).toBe('COMPLETED');
    expect(store.lessons().find((l) => l.id === 2)?.completedAt).toBe('2026-01-03T00:00:00Z');
    expect(api.learn).toHaveBeenCalledTimes(1);
  });

  it('knows when the whole course is completed', () => {
    store.load(1);
    expect(store.courseCompleted()).toBe(false);
    store.applyUpdate(response(3, { courseProgress: { completedLessons: 3, totalLessons: 3, percent: 100, completed: true } }));
    expect(store.courseCompleted()).toBe(true);
  });

  it('delivers progress parked offline before loading the course', () => {
    localStorage.setItem(
      'ascend.pending-progress.v1.1',
      JSON.stringify({ '2': { lessonId: 2, position: 250, watchedDelta: 12, duration: 600, ended: false, savedAt: 1 } }),
    );
    api.send.mockReturnValue(of(response(2)));

    store.load(1);

    expect(api.send).toHaveBeenCalledWith(2, expect.objectContaining({ position: 250, watchedDelta: 12 }));
    expect(localStorage.getItem('ascend.pending-progress.v1.1')).toBeNull();
    expect(store.status()).toBe('ready');
  });

  it('hands out the autoplay request exactly once', () => {
    expect(store.consumeAutoplay()).toBe(false);
    store.requestAutoplay();
    expect(store.consumeAutoplay()).toBe(true);
    expect(store.consumeAutoplay()).toBe(false);
  });
});
