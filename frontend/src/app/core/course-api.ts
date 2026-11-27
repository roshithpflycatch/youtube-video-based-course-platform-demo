import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { API_BASE_URL } from './api-base-url';
import {
  CourseDetail,
  CourseSummary,
  LearningCourse,
  LessonProgress,
  ProgressUpdateRequest,
  ProgressUpdateResponse,
} from './models';

/** How the progress tracker talks to the server (swappable in tests). */
export interface ProgressTransport {
  send(lessonId: number, body: ProgressUpdateRequest): Observable<ProgressUpdateResponse>;
  /** Fire-and-forget request that survives the page being closed. */
  sendKeepalive(lessonId: number, body: ProgressUpdateRequest): void;
}

/** Thin typed wrapper around the REST API. */
@Injectable({ providedIn: 'root' })
export class CourseApi implements ProgressTransport {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly auth = inject(AuthService);

  courses(): Observable<CourseSummary[]> {
    return this.http.get<CourseSummary[]>(`${this.base}/courses`);
  }

  course(courseId: number | string): Observable<CourseDetail> {
    return this.http.get<CourseDetail>(`${this.base}/courses/${courseId}`);
  }

  enroll(courseId: number | string): Observable<CourseSummary> {
    return this.http.post<CourseSummary>(`${this.base}/courses/${courseId}/enroll`, {});
  }

  learn(courseId: number | string): Observable<LearningCourse> {
    return this.http.get<LearningCourse>(`${this.base}/courses/${courseId}/learn`);
  }

  lessonProgress(lessonId: number): Observable<LessonProgress> {
    return this.http.get<LessonProgress>(`${this.base}/lessons/${lessonId}/progress`);
  }

  send(lessonId: number, body: ProgressUpdateRequest): Observable<ProgressUpdateResponse> {
    return this.http.post<ProgressUpdateResponse>(`${this.base}/lessons/${lessonId}/progress`, body);
  }

  sendKeepalive(lessonId: number, body: ProgressUpdateRequest): void {
    const token = this.auth.token();
    if (!token || typeof fetch === 'undefined') {
      return;
    }
    // `keepalive` lets the browser finish the request while the page unloads.
    void fetch(`${this.base}/lessons/${lessonId}/progress`, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }).catch(() => undefined);
  }
}
