import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ClockPipe, DurationPipe } from '../core/format-time';
import { CourseApi } from '../core/course-api';
import { errorMessage } from '../core/http-error';
import { CourseDetail } from '../core/models';
import { ToastService } from '../core/toast.service';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-course-detail-page',
  imports: [RouterLink, Icon, ClockPipe, DurationPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './course-detail-page.html',
  styleUrl: './course-detail-page.scss',
})
export class CourseDetailPage {
  readonly courseId = input.required<string>();

  private readonly api = inject(CourseApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly course = signal<CourseDetail | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly enrolling = signal(false);

  constructor() {
    effect(() => {
      const id = this.courseId();
      untracked(() => this.load(id));
    });
  }

  protected load(id: string = this.courseId()): void {
    this.error.set(null);
    this.course.set(null);
    this.api.course(id).subscribe({
      next: (course) => this.course.set(course),
      error: (err: unknown) => this.error.set(errorMessage(err, 'We could not load this course.')),
    });
  }

  protected enroll(course: CourseDetail): void {
    this.enrolling.set(true);
    this.api.enroll(course.id).subscribe({
      next: () => {
        this.toast.show(`You're enrolled in “${course.title}”.`, 'success');
        void this.router.navigate(['/learn', course.id]);
      },
      error: (err: unknown) => {
        this.enrolling.set(false);
        this.toast.show(errorMessage(err, 'Enrolment failed. Please try again.'), 'error');
      },
    });
  }
}
