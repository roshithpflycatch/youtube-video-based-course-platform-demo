import { ChangeDetectionStrategy, Component, OnDestroy, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { CourseApi } from '../core/course-api';
import { ClockPipe, DurationPipe } from '../core/format-time';
import { LessonProgress } from '../core/models';
import { AutoAdvance, PreferencesService } from '../core/preferences.service';
import { ToastService } from '../core/toast.service';
import { PlaybackEvent, PlayerFailure } from '../player/playback-event';
import { VideoPlayer } from '../player/video-player';
import { Icon } from '../shared/icon';
import { LearningStore } from './learning-store';
import { PendingProgressStore } from './pending-progress-store';
import { ProgressTracker, SyncState } from './progress-tracker';

interface Session {
  lessonId: number;
  videoId: string;
  startAt: number;
  autoplay: boolean;
}

const COUNTDOWN_SECONDS = 5;

/** Where to resume: exactly where the learner stopped, unless they had already finished the video. */
export function resumePosition(
  progress: Pick<LessonProgress, 'lastWatchedPosition'>,
  durationSeconds: number,
): number {
  const position = progress.lastWatchedPosition ?? 0;
  if (position < 5) {
    return 0;
  }
  if (durationSeconds > 0 && position >= durationSeconds - 10) {
    return 0; // they watched to the end last time – start over rather than at the last second
  }
  return position;
}

/**
 * One lesson: player, title/description, previous/next navigation, auto-advance.
 * Owns a ProgressTracker per opened lesson and flushes it when the lesson changes or the view closes.
 */
@Component({
  selector: 'app-lesson-view',
  imports: [VideoPlayer, RouterLink, Icon, ClockPipe, DurationPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lesson-view.html',
  styleUrl: './lesson-view.scss',
})
export class LessonView implements OnDestroy {
  readonly courseId = input.required<string>();
  readonly lessonId = input.required<string>();

  protected readonly store = inject(LearningStore);
  protected readonly prefs = inject(PreferencesService);
  private readonly api = inject(CourseApi);
  private readonly auth = inject(AuthService);
  private readonly pending = inject(PendingProgressStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly lesson = computed(() => this.store.currentLesson());
  protected readonly session = signal<Session | null>(null);
  protected readonly syncState = signal<SyncState>('idle');
  protected readonly resumedAt = signal<number | null>(null);
  protected readonly ended = signal(false);
  protected readonly countdown = signal<number | null>(null);
  protected readonly bannerDismissed = signal(false);
  private readonly countdownCancelled = signal(false);

  protected readonly completed = computed(() => this.lesson()?.status === 'COMPLETED');
  protected readonly autoAdvanceOptions: { value: AutoAdvance; label: string }[] = [
    { value: 'off', label: 'Stay on the lesson' },
    { value: 'load', label: 'Load the next lesson (paused)' },
    { value: 'play', label: 'Load and play the next lesson' },
  ];

  private tracker: ProgressTracker | null = null;
  private openToken = 0;
  private countdownTimer?: ReturnType<typeof setInterval>;
  private resumedTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    // Open (or switch to) the lesson named in the URL.
    effect(() => {
      const id = Number(this.lessonId());
      untracked(() => this.open(id));
    });

    // After a lesson ends, load the next one (autoplay only when the learner opted in).
    effect(() => {
      const eligible =
        this.ended() &&
        this.completed() &&
        this.store.nextLesson() !== null &&
        this.prefs.autoAdvance() !== 'off' &&
        !this.countdownCancelled();
      untracked(() => (eligible ? this.startCountdown() : this.stopCountdown()));
    });
  }

  ngOnDestroy(): void {
    this.closeSession();
    this.store.select(null);
  }

  /* ----------------------------- Player wiring ----------------------------- */

  protected onPlayback(event: PlaybackEvent): void {
    this.tracker?.handle(event);
    if (event.type === 'play') {
      this.ended.set(false);
      this.countdownCancelled.set(false);
    } else if (event.type === 'ended') {
      this.ended.set(true);
    }
  }

  protected onPlayerFailed(failure: PlayerFailure): void {
    this.toast.show(failure.message, 'error', 6000);
  }

  /* ----------------------------- Navigation ----------------------------- */

  protected goNext(autoplay = false): void {
    const next = this.store.nextLesson();
    if (!next) {
      return;
    }
    this.stopCountdown();
    if (autoplay) {
      this.store.requestAutoplay();
    }
    void this.router.navigate(['/learn', this.store.course()?.id, 'lessons', next.id]);
  }

  protected cancelCountdown(): void {
    this.countdownCancelled.set(true);
  }

  protected setAutoAdvance(event: Event): void {
    this.prefs.setAutoAdvance((event.target as HTMLSelectElement).value as AutoAdvance);
  }

  /* ----------------------------- Internals ----------------------------- */

  private open(lessonId: number): void {
    this.closeSession();
    const lesson = this.store.lessons().find((l) => l.id === lessonId);
    const course = this.store.course();
    if (!course) {
      return;
    }
    if (!lesson) {
      this.toast.show('That lesson does not exist in this course.', 'warning');
      void this.router.navigate(['/learn', course.id], { replaceUrl: true });
      return;
    }
    this.store.select(lesson.id);
    const token = ++this.openToken;
    const videoId = lesson.youtubeVideoId;

    // Ask the server for the freshest position (another device may have moved it on).
    this.api
      .lessonProgress(lesson.id)
      .pipe(catchError(() => of<LessonProgress | null>(null)))
      .subscribe((fresh) => {
        if (token !== this.openToken) {
          return; // the learner already moved on
        }
        const startAt = resumePosition(fresh ?? lesson, lesson.durationSeconds);
        const user = this.auth.user();
        if (user) {
          this.tracker = new ProgressTracker({
            lessonId: lesson.id,
            userId: user.id,
            transport: this.api,
            pending: this.pending,
            durationHint: lesson.durationSeconds,
            onSyncState: (state) => this.syncState.set(state),
            onResponse: (response) => {
              this.store.applyUpdate(response);
              if (response.newlyCompleted) {
                this.toast.show(
                  response.courseProgress.completed
                    ? 'Lesson completed – and that finishes the whole course!'
                    : 'Lesson completed!',
                  'success',
                );
              }
            },
          });
        }
        this.session.set({ lessonId: lesson.id, videoId, startAt, autoplay: this.store.consumeAutoplay() });
        if (startAt > 0) {
          this.resumedAt.set(startAt);
          this.resumedTimer = setTimeout(() => this.resumedAt.set(null), 6000);
        }
      });
  }

  private closeSession(): void {
    this.openToken++;
    this.tracker?.dispose();
    this.tracker = null;
    this.stopCountdown();
    clearTimeout(this.resumedTimer);
    this.session.set(null);
    this.syncState.set('idle');
    this.resumedAt.set(null);
    this.ended.set(false);
    this.countdownCancelled.set(false);
  }

  private startCountdown(): void {
    if (this.countdownTimer) {
      return;
    }
    this.countdown.set(COUNTDOWN_SECONDS);
    this.countdownTimer = setInterval(() => {
      const left = (this.countdown() ?? 0) - 1;
      if (left <= 0) {
        this.goNext(this.prefs.autoAdvance() === 'play');
      } else {
        this.countdown.set(left);
      }
    }, 1000);
  }

  private stopCountdown(): void {
    clearInterval(this.countdownTimer);
    this.countdownTimer = undefined;
    this.countdown.set(null);
  }
}
