import { LearningCourse, LearningLesson, ProgressUpdateResponse } from '../core/models';

export function lesson(id: number, overrides: Partial<LearningLesson> = {}): LearningLesson {
  return {
    id,
    sectionId: id <= 2 ? 10 : 20,
    title: `Lesson ${id}`,
    description: `About lesson ${id}`,
    youtubeVideoId: `vid${id}`,
    durationSeconds: 600,
    displayOrder: id,
    status: 'NOT_STARTED',
    lastWatchedPosition: 0,
    watchedDuration: 0,
    completionPercentage: 0,
    completedAt: null,
    lastWatchedAt: null,
    ...overrides,
  };
}

/** 2 sections × (2 + 1) lessons; lesson 1 completed, lesson 2 partly watched, lesson 3 untouched. */
export function course(): LearningCourse {
  return {
    id: 1,
    title: 'Test course',
    description: 'A course for tests',
    thumbnail: '',
    completionThreshold: 0.9,
    progress: { completedLessons: 1, totalLessons: 3, percent: 33, completed: false },
    resumeLessonId: 2,
    sections: [
      {
        id: 10,
        title: 'Basics',
        displayOrder: 1,
        lessons: [
          lesson(1, { status: 'COMPLETED', completionPercentage: 100, completedAt: '2026-01-01T00:00:00Z' }),
          lesson(2, { status: 'IN_PROGRESS', completionPercentage: 40, lastWatchedPosition: 245 }),
        ],
      },
      {
        id: 20,
        title: 'Advanced',
        displayOrder: 2,
        lessons: [lesson(3)],
      },
    ],
  };
}

export function response(
  lessonId: number,
  overrides: Partial<ProgressUpdateResponse> = {},
): ProgressUpdateResponse {
  return {
    progress: {
      lessonId,
      status: 'IN_PROGRESS',
      lastWatchedPosition: 100,
      watchedDuration: 90,
      completionPercentage: 15,
      completedAt: null,
      lastWatchedAt: '2026-01-02T00:00:00Z',
    },
    courseProgress: { completedLessons: 1, totalLessons: 3, percent: 33, completed: false },
    newlyCompleted: false,
    nextLessonId: null,
    ...overrides,
  };
}
