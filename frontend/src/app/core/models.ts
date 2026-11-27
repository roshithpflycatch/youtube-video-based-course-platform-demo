/** Shapes of the REST API – see docs/API.md. All times are seconds / ISO-8601 strings. */

export type LessonStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';

export interface User {
  id: number;
  email: string;
  displayName: string;
}

export interface AuthResponse {
  token: string;
  expiresAt: string;
  user: User;
}

export interface CourseSummary {
  id: number;
  title: string;
  description: string;
  thumbnail: string;
  sectionCount: number;
  lessonCount: number;
  totalDurationSeconds: number;
  enrolled: boolean;
  completedLessons: number;
  progressPercent: number;
}

export interface OutlineLesson {
  id: number;
  title: string;
  description: string;
  durationSeconds: number;
  displayOrder: number;
}

export interface OutlineSection {
  id: number;
  title: string;
  displayOrder: number;
  lessons: OutlineLesson[];
}

export interface CourseDetail {
  id: number;
  title: string;
  description: string;
  thumbnail: string;
  enrolled: boolean;
  lessonCount: number;
  totalDurationSeconds: number;
  sections: OutlineSection[];
}

export interface CourseProgress {
  completedLessons: number;
  totalLessons: number;
  percent: number;
  completed: boolean;
}

export interface LessonProgress {
  lessonId: number;
  status: LessonStatus;
  lastWatchedPosition: number;
  watchedDuration: number;
  completionPercentage: number;
  completedAt: string | null;
  lastWatchedAt: string | null;
}

export interface LearningLesson {
  id: number;
  sectionId: number;
  title: string;
  description: string;
  youtubeVideoId: string;
  durationSeconds: number;
  displayOrder: number;
  status: LessonStatus;
  lastWatchedPosition: number;
  watchedDuration: number;
  completionPercentage: number;
  completedAt: string | null;
  lastWatchedAt: string | null;
}

export interface LearningSection {
  id: number;
  title: string;
  displayOrder: number;
  lessons: LearningLesson[];
}

export interface LearningCourse {
  id: number;
  title: string;
  description: string;
  thumbnail: string;
  completionThreshold: number;
  progress: CourseProgress;
  resumeLessonId: number | null;
  sections: LearningSection[];
}

export interface ProgressUpdateRequest {
  position: number;
  watchedDelta: number;
  duration?: number;
  ended?: boolean;
}

export interface ProgressUpdateResponse {
  progress: LessonProgress;
  courseProgress: CourseProgress;
  newlyCompleted: boolean;
  nextLessonId: number | null;
}

/** RFC 9457 problem detail returned by the API (plus our `code`). */
export interface ProblemDetail {
  status?: number;
  title?: string;
  detail?: string;
  code?: string;
  errors?: Record<string, string>;
}
