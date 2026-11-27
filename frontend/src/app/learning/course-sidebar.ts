import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ClockPipe, DurationPipe } from '../core/format-time';
import { LearningCourse, LearningLesson, LearningSection } from '../core/models';
import { readJson, writeJson } from '../core/safe-storage';
import { Icon } from '../shared/icon';
import { ProgressBar } from '../shared/progress-bar';

type RowState = 'completed' | 'current' | 'pending';

/**
 * Course outline: overall progress, expandable sections and lessons. A lesson is simply completed (✓)
 * or not (○); the lesson being watched is highlighted (▶). Every lesson can be opened at any time.
 * Which sections are open is remembered per course so navigation state survives reloads.
 */
@Component({
  selector: 'app-course-sidebar',
  imports: [RouterLink, Icon, ProgressBar, ClockPipe, DurationPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './course-sidebar.html',
  styleUrl: './course-sidebar.scss',
})
export class CourseSidebar {
  readonly course = input.required<LearningCourse>();
  readonly currentLessonId = input<number | null>(null);

  private readonly open = signal<ReadonlySet<number>>(new Set());
  private loadedFor: number | null = null;

  protected readonly percent = computed(() => this.course().progress.percent);

  constructor() {
    // Restore remembered sections when the course changes.
    effect(() => {
      const courseId = this.course().id;
      if (this.loadedFor !== courseId) {
        this.loadedFor = courseId;
        const saved = readJson<number[]>(this.storageKey(courseId));
        untracked(() => this.open.set(new Set(saved ?? [])));
      }
    });

    // Always keep the section of the current lesson open.
    effect(() => {
      const lessonId = this.currentLessonId();
      const section = this.course().sections.find((s) => s.lessons.some((l) => l.id === lessonId));
      if (section && !untracked(this.open).has(section.id)) {
        untracked(() => this.setOpen(new Set([...this.open(), section.id])));
      }
    });
  }

  protected isOpen(sectionId: number): boolean {
    return this.open().has(sectionId);
  }

  protected toggle(sectionId: number): void {
    const next = new Set(this.open());
    if (!next.delete(sectionId)) {
      next.add(sectionId);
    }
    this.setOpen(next);
  }

  protected completedIn(section: LearningSection): number {
    return section.lessons.filter((l) => l.status === 'COMPLETED').length;
  }

  protected durationOf(section: LearningSection): number {
    return section.lessons.reduce((sum, l) => sum + l.durationSeconds, 0);
  }

  protected stateOf(lesson: LearningLesson): RowState {
    if (lesson.status === 'COMPLETED') {
      return 'completed';
    }
    return lesson.id === this.currentLessonId() ? 'current' : 'pending';
  }

  protected stateLabel(lesson: LearningLesson): string {
    const completed = lesson.status === 'COMPLETED';
    const current = lesson.id === this.currentLessonId();
    return `${completed ? 'Completed' : 'Not completed'}${current ? ', current lesson' : ''}`;
  }

  private setOpen(next: ReadonlySet<number>): void {
    this.open.set(next);
    writeJson(this.storageKey(this.course().id), [...next]);
  }

  private storageKey(courseId: number): string {
    return `ascend.sidebar.v1.${courseId}`;
  }
}
