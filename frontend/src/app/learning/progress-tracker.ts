import { HttpErrorResponse } from '@angular/common/http';
import { ProgressTransport } from '../core/course-api';
import { ProgressUpdateRequest, ProgressUpdateResponse } from '../core/models';
import { PlaybackEvent } from '../player/playback-event';
import { PendingProgressStore } from './pending-progress-store';

export type SyncState = 'idle' | 'saving' | 'saved' | 'offline' | 'error';

export interface TrackerOptions {
  lessonId: number;
  userId: number;
  transport: ProgressTransport;
  pending: PendingProgressStore;
  /** Called with every successful server response (updates the course state in the UI). */
  onResponse: (response: ProgressUpdateResponse) => void;
  onSyncState?: (state: SyncState) => void;
  durationHint?: number;
  /** How often to save while playing. Default 10 s. */
  heartbeatMs?: number;
  /** Clock override for tests. */
  now?: () => number;
  /** Attach pagehide / visibilitychange / online listeners. Default true. */
  listenToPage?: boolean;
}

/** Highest playback speed we allow when judging whether elapsed video time is plausible. */
const PLAUSIBILITY_SLACK = 1.5;
const SEEK_FLUSH_DELAY_MS = 1500;
const MAX_RETRY_DELAY_MS = 30_000;

/** 4xx means "the server understood and said no" – retrying can't help (except 408/429). */
export function isPermanentFailure(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    error.status >= 400 &&
    error.status < 500 &&
    error.status !== 408 &&
    error.status !== 429
  );
}

/**
 * Turns raw playback events for ONE lesson into efficient, reliable progress saves.
 *
 *  - Counts *watched* seconds only when the clock advances roughly in step with real time
 *    (so scrubbing to the end never counts as watching – the server double-checks this).
 *  - Saves every `heartbeatMs` while playing, and immediately on pause / end / seek-settle /
 *    page-hide / dispose.
 *  - Single flight: never two requests at once. Changes that arrive while a request is out are
 *    coalesced into exactly one follow-up request.
 *  - Failures keep the unsent watch time, retry with exponential back-off (and on `online`),
 *    and park the data in a localStorage outbox so it survives a refresh.
 */
export class ProgressTracker {
  private readonly heartbeatMs: number;
  private readonly now: () => number;

  private position = 0;
  private duration: number;
  private rate = 1;

  private pendingDelta = 0;
  private ended = false;
  private dirty = false;

  private playing = false;
  private lastTime: number | null = null;
  private lastWall = 0;

  private inFlight = false;
  private resend = false;
  private failures = 0;
  private stopped = false;
  private disposed = false;

  private heartbeatTimer?: ReturnType<typeof setInterval>;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private seekTimer?: ReturnType<typeof setTimeout>;

  constructor(private readonly opts: TrackerOptions) {
    this.heartbeatMs = opts.heartbeatMs ?? 10_000;
    this.now = opts.now ?? (() => Date.now());
    this.duration = opts.durationHint ?? 0;

    // Anything a previous session failed to deliver goes out first.
    const leftover = opts.pending.take(opts.userId, opts.lessonId);
    if (leftover) {
      this.pendingDelta = leftover.watchedDelta;
      this.ended = leftover.ended;
      this.position = leftover.position;
      this.dirty = true;
      queueMicrotask(() => this.flush());
    }

    if (opts.listenToPage !== false && typeof window !== 'undefined') {
      window.addEventListener('pagehide', this.onPageHide);
      window.addEventListener('online', this.onOnline);
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  /** Feed every event the player emits. */
  handle(event: PlaybackEvent): void {
    if (this.disposed) {
      return;
    }
    const now = this.now();
    if (event.duration > 0) {
      this.duration = event.duration;
    }
    this.rate = event.rate > 0 ? event.rate : 1;

    switch (event.type) {
      case 'tick':
        if (this.playing) {
          this.advance(event.time, now);
        }
        break;
      case 'play':
        this.playing = true;
        this.lastTime = event.time;
        this.lastWall = now;
        this.setPosition(event.time);
        this.startHeartbeat();
        break;
      case 'buffering':
        // The media clock is stalled; don't credit the stall, resume counting after 'play'.
        this.lastTime = null;
        break;
      case 'pause':
        this.advance(event.time, now);
        this.playing = false;
        this.lastTime = null;
        this.stopHeartbeat();
        this.flush();
        break;
      case 'seek':
        this.setPosition(event.time);
        this.lastTime = this.playing ? event.time : null;
        this.lastWall = now;
        this.dirty = true;
        this.scheduleSeekFlush();
        break;
      case 'ended':
        this.advance(event.time, now);
        this.playing = false;
        this.lastTime = null;
        this.stopHeartbeat();
        this.ended = true;
        this.flush();
        break;
    }
  }

  /** Send whatever is unsent. `keepalive` is for page unload: fire-and-forget, never queued. */
  flush(keepalive = false): void {
    if (this.stopped || this.nothingToSend()) {
      return;
    }
    if (keepalive) {
      const body = this.takeBody();
      this.opts.transport.sendKeepalive(this.opts.lessonId, body);
      return;
    }
    if (this.inFlight) {
      this.resend = true; // coalesce: exactly one follow-up once the current request returns
      return;
    }
    this.send();
  }

  /** Final flush and cleanup; the final request still completes after disposal. */
  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.stopHeartbeat();
    clearTimeout(this.seekTimer);
    clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', this.onPageHide);
      window.removeEventListener('online', this.onOnline);
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.flush();
    this.disposed = true;
  }

  /* ----------------------------------------------------------------------- */

  private advance(time: number, now: number): void {
    if (this.lastTime !== null) {
      const videoDelta = time - this.lastTime;
      const wallSeconds = (now - this.lastWall) / 1000;
      // Forward movement that matches wall-clock time × speed is "watching"; bigger jumps are seeks.
      if (videoDelta > 0 && videoDelta <= wallSeconds * this.rate * PLAUSIBILITY_SLACK + 0.75) {
        this.pendingDelta += videoDelta;
      }
    }
    this.lastTime = time;
    this.lastWall = now;
    this.setPosition(time);
  }

  private setPosition(time: number): void {
    const clamped = this.duration > 0 ? Math.min(time, this.duration) : time;
    if (Math.abs(clamped - this.position) >= 0.5) {
      this.dirty = true;
    }
    this.position = Math.max(0, clamped);
  }

  private nothingToSend(): boolean {
    return !this.dirty && this.pendingDelta < 0.05 && !this.ended;
  }

  private takeBody(): ProgressUpdateRequest {
    const body: ProgressUpdateRequest = {
      position: round(this.position, 1),
      watchedDelta: round(this.pendingDelta, 2),
    };
    if (this.duration > 0) {
      body.duration = Math.round(this.duration);
    }
    if (this.ended) {
      body.ended = true;
    }
    this.pendingDelta = 0;
    this.ended = false;
    this.dirty = false;
    return body;
  }

  private send(): void {
    const body = this.takeBody();
    this.inFlight = true;
    this.resend = false;
    this.emitState('saving');

    this.opts.transport.send(this.opts.lessonId, body).subscribe({
      next: (response) => {
        this.inFlight = false;
        this.failures = 0;
        this.opts.pending.remove(this.opts.userId, this.opts.lessonId);
        this.emitState('saved');
        this.opts.onResponse(response);
        if (this.resend) {
          this.flush();
        }
      },
      error: (error: unknown) => {
        this.inFlight = false;
        // Put the unsent watch time back so the next attempt carries it.
        this.pendingDelta += body.watchedDelta;
        this.ended = this.ended || !!body.ended;
        this.dirty = true;
        if (isPermanentFailure(error)) {
          this.stopped = true; // 401 is handled by the auth interceptor; 403/404 can't be fixed by retrying
          this.stopHeartbeat();
          this.emitState('error');
          return;
        }
        this.failures++;
        this.emitState('offline');
        this.parkInOutbox();
        this.scheduleRetry();
      },
    });
  }

  private parkInOutbox(): void {
    this.opts.pending.put(this.opts.userId, {
      lessonId: this.opts.lessonId,
      position: this.position,
      watchedDelta: this.pendingDelta,
      duration: this.duration,
      ended: this.ended,
      savedAt: this.now(),
    });
  }

  private scheduleRetry(): void {
    if (this.disposed || this.retryTimer) {
      return;
    }
    const delay = Math.min(MAX_RETRY_DELAY_MS, 2000 * 2 ** Math.min(this.failures - 1, 5));
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      this.flush();
    }, delay);
  }

  private startHeartbeat(): void {
    if (this.heartbeatTimer) {
      return;
    }
    this.heartbeatTimer = setInterval(() => this.flush(), this.heartbeatMs);
  }

  private stopHeartbeat(): void {
    clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = undefined;
  }

  /** Seeking fires a burst of events; save once the learner settles. */
  private scheduleSeekFlush(): void {
    clearTimeout(this.seekTimer);
    this.seekTimer = setTimeout(() => this.flush(), SEEK_FLUSH_DELAY_MS);
  }

  private emitState(state: SyncState): void {
    this.opts.onSyncState?.(state);
  }

  private readonly onPageHide = (): void => this.flush(true);

  private readonly onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      this.flush(true);
    }
  };

  private readonly onOnline = (): void => {
    this.failures = 0;
    clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    this.flush();
  };
}

function round(value: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}
