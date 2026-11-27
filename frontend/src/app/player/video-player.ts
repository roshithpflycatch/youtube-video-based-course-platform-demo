/// <reference types="youtube" />
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { YouTubePlayer } from '@angular/youtube-player';
import { timer } from 'rxjs';
import { ClockPipe } from '../core/format-time';
import { PLAYBACK_RATES, PreferencesService } from '../core/preferences.service';
import { Icon } from '../shared/icon';
import {
  PlaybackEvent,
  PlaybackEventType,
  PlayerFailure,
  PlayerState,
  describePlayerError,
} from './playback-event';
import { SeekBar } from './seek-bar';
import { SpeedMenu } from './speed-menu';

const POLL_MS = 250;
const LOAD_TIMEOUT_MS = 20_000;
const SEEK_SMALL = 5;
const SEEK_BIG = 10;

/**
 * Branded video player built on `@angular/youtube-player` (the YouTube IFrame Player API).
 *
 * The YouTube iframe is rendered with its own chrome switched off (`controls=0`, no keyboard,
 * no fullscreen button) and is never covered or altered: all our controls live in a bar *below*
 * the video, and YouTube's own attribution/title/error UI stays exactly as YouTube renders it.
 *
 * One instance per video – the learn page recreates it when the lesson changes.
 */
@Component({
  selector: 'app-video-player',
  imports: [YouTubePlayer, SeekBar, SpeedMenu, Icon, ClockPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './video-player.html',
  styleUrl: './video-player.scss',
  host: {
    '(document:keydown)': 'onDocumentKey($event)',
    '(document:fullscreenchange)': 'onFullscreenChange()',
    '(window:blur)': 'onWindowBlur()',
  },
})
export class VideoPlayer implements OnInit {
  readonly videoId = input.required<string>();
  /** Where to start, in seconds (read once when the player is created). */
  readonly startAt = input(0);
  /** Start playing as soon as the player is ready (set after a user-approved auto-advance). */
  readonly autoplay = input(false);
  /** Duration from the course data, shown until the player reports the real one. */
  readonly durationHint = input(0);
  readonly lessonTitle = input('');

  /** Domain events for progress tracking. */
  readonly playback = output<PlaybackEvent>();
  /** Fired when YouTube refuses/can't load the video. */
  readonly failed = output<PlayerFailure>();

  private readonly prefs = inject(PreferencesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly yt = viewChild(YouTubePlayer);
  private readonly shell = viewChild<ElementRef<HTMLElement>>('shell');

  /** Stable object: changing `playerVars` would make the YouTube component rebuild the iframe. */
  protected readonly playerVars: YT.PlayerVars = {
    controls: 0, // we render our own controls
    disablekb: 1, // we provide keyboard shortcuts
    fs: 0, // fullscreen is handled by our container so the controls stay visible
    rel: 0, // related videos limited to the same channel
    iv_load_policy: 3, // no annotations
    playsinline: 1,
    enablejsapi: 1,
    origin: typeof location === 'undefined' ? undefined : location.origin,
  };
  protected readonly rates = PLAYBACK_RATES;

  protected start = 0;
  protected readonly attempt = signal(0);
  protected readonly ready = signal(false);
  protected readonly state = signal<number>(PlayerState.UNSTARTED);
  protected readonly currentTime = signal(0);
  protected readonly duration = signal(0);
  protected readonly buffered = signal(0);
  protected readonly volume = signal(this.prefs.volume());
  protected readonly muted = signal(this.prefs.muted());
  protected readonly rate = signal(this.prefs.rate());
  protected readonly failure = signal<PlayerFailure | null>(null);
  protected readonly scrubTime = signal<number | null>(null);
  protected readonly showShortcuts = signal(false);
  private readonly nativeFullscreen = signal(false);
  protected readonly pseudoFullscreen = signal(false);

  /** Controls work only once YouTube is ready and hasn't reported a failure (it can fire onReady, then onError). */
  protected readonly usable = computed(() => this.ready() && !this.failure());
  protected readonly isFullscreen = computed(() => this.nativeFullscreen() || this.pseudoFullscreen());
  protected readonly wantsPlay = computed(
    () => this.state() === PlayerState.PLAYING || this.state() === PlayerState.BUFFERING,
  );
  protected readonly buffering = computed(() => this.ready() && this.state() === PlayerState.BUFFERING);
  protected readonly shownDuration = computed(() => this.duration() || this.durationHint());
  protected readonly shownTime = computed(() => this.scrubTime() ?? this.currentTime());
  protected readonly volumeIcon = computed(() => {
    const v = this.muted() ? 0 : this.volume();
    return v === 0 ? 'volume-0' : v < 50 ? 'volume-1' : 'volume-2';
  });

  /** The learner pressed play before YouTube finished cueing the video; replay it once cued. */
  private playRequested = false;
  /** Set by "Try again" (an explicit user gesture): start playing as soon as the rebuilt player is ready. */
  private playOnReady = false;
  private loadTimer?: ReturnType<typeof setTimeout>;
  private seekHold: { target: number; until: number } | null = null;

  constructor() {
    timer(0, POLL_MS).pipe(takeUntilDestroyed()).subscribe(() => this.poll());
    this.destroyRef.onDestroy(() => {
      clearTimeout(this.loadTimer);
      if (this.nativeFullscreen() && typeof document !== 'undefined' && document.fullscreenElement) {
        void document.exitFullscreen();
      }
    });
  }

  ngOnInit(): void {
    this.start = Math.max(0, this.startAt());
    this.currentTime.set(this.start);
    this.armLoadTimeout();
  }

  /* ------------------------------ YouTube events ------------------------------ */

  protected onReady(): void {
    clearTimeout(this.loadTimer);
    const player = this.yt();
    if (!player) {
      return;
    }
    this.ready.set(true);
    player.setVolume(this.volume());
    if (this.muted()) {
      player.mute();
    } else {
      player.unMute();
    }
    player.setPlaybackRate(this.rate());
    this.duration.set(player.getDuration() || this.durationHint());
    if (this.autoplay() || this.playOnReady) {
      this.playOnReady = false;
      // @angular/youtube-player cues the video right after `ready`, which would cancel a play issued
      // now – so also replay it when the CUED state arrives (see onStateChange).
      this.playRequested = true;
      player.playVideo();
    }
  }

  protected onStateChange(event: YT.OnStateChangeEvent): void {
    const state = event.data as number;
    this.state.set(state);
    const player = this.yt();
    const time = player?.getCurrentTime() ?? this.currentTime();

    switch (state) {
      case PlayerState.CUED:
        if (this.playRequested) {
          this.playRequested = false;
          player?.playVideo();
        }
        break;
      case PlayerState.PLAYING:
        this.playRequested = false;
        // YouTube can reset the speed when a new video starts; re-apply the learner's choice.
        if (player && player.getPlaybackRate() !== this.rate()) {
          player.setPlaybackRate(this.rate());
        }
        this.currentTime.set(time);
        this.emit('play', time);
        break;
      case PlayerState.PAUSED:
        this.currentTime.set(time);
        this.emit('pause', time);
        break;
      case PlayerState.BUFFERING:
        this.emit('buffering', time);
        break;
      case PlayerState.ENDED: {
        const end = this.duration() || time;
        this.currentTime.set(end);
        this.emit('ended', end);
        break;
      }
    }
  }

  protected onRateChange(event: YT.OnPlaybackRateChangeEvent): void {
    this.rate.set(event.data);
  }

  protected onError(event: YT.OnErrorEvent): void {
    this.fail(describePlayerError(event.data as number));
  }

  protected retry(): void {
    // Come back where playback stopped (not at the lesson's original resume point) and carry on.
    const at = Math.floor(this.currentTime());
    if (at > 3 && (this.shownDuration() === 0 || at < this.shownDuration() - 3)) {
      this.start = at;
    }
    this.playOnReady = true;
    this.failure.set(null);
    this.ready.set(false);
    this.state.set(PlayerState.UNSTARTED);
    this.attempt.update((n) => n + 1);
    this.armLoadTimeout();
  }

  /* ------------------------------ Controls ------------------------------ */

  protected togglePlay(): void {
    const player = this.yt();
    if (!player || !this.usable()) {
      return;
    }
    if (this.wantsPlay()) {
      this.playRequested = false;
      player.pauseVideo();
    } else {
      // A play() that races the initial cue can be dropped by YouTube – remember it and retry on CUED.
      this.playRequested = this.state() === PlayerState.UNSTARTED;
      player.playVideo();
    }
  }

  protected seekBy(delta: number): void {
    this.seekTo(this.currentTime() + delta);
  }

  protected seekTo(seconds: number): void {
    const player = this.yt();
    if (!player || !this.usable()) {
      return;
    }
    const max = this.shownDuration() || Number.MAX_SAFE_INTEGER;
    const target = Math.min(max, Math.max(0, seconds));
    player.seekTo(target, true);
    this.currentTime.set(target);
    this.seekHold = { target, until: performance.now() + 1200 };
    this.emit('seek', target);
  }

  protected onScrub(time: number | null): void {
    this.scrubTime.set(time);
  }

  protected toggleMute(): void {
    const player = this.yt();
    if (!player) {
      return;
    }
    const muted = !this.muted();
    if (muted) {
      player.mute();
    } else {
      player.unMute();
      if (this.volume() === 0) {
        this.applyVolume(40);
      }
    }
    this.muted.set(muted);
    this.prefs.setMuted(muted);
  }

  protected onVolumeInput(event: Event): void {
    this.applyVolume(Number((event.target as HTMLInputElement).value));
  }

  private applyVolume(volume: number): void {
    const player = this.yt();
    const v = Math.min(100, Math.max(0, Math.round(volume)));
    this.volume.set(v);
    this.prefs.setVolume(v);
    player?.setVolume(v);
    const muted = v === 0;
    if (muted !== this.muted()) {
      this.muted.set(muted);
      this.prefs.setMuted(muted);
      if (muted) {
        player?.mute();
      } else {
        player?.unMute();
      }
    }
  }

  protected setRate(rate: number): void {
    this.yt()?.setPlaybackRate(rate);
    this.rate.set(rate);
    this.prefs.setRate(rate);
  }

  private stepRate(direction: 1 | -1): void {
    const index = PLAYBACK_RATES.indexOf(this.rate() as (typeof PLAYBACK_RATES)[number]);
    const next = PLAYBACK_RATES[Math.min(PLAYBACK_RATES.length - 1, Math.max(0, index + direction))];
    this.setRate(next);
  }

  protected toggleFullscreen(): void {
    const el = this.shell()?.nativeElement;
    if (!el) {
      return;
    }
    if (this.pseudoFullscreen()) {
      this.pseudoFullscreen.set(false);
    } else if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (document.fullscreenEnabled && el.requestFullscreen) {
      // iOS Safari lacks element fullscreen – fall back to a fixed, full-viewport layout.
      el.requestFullscreen().catch(() => this.pseudoFullscreen.set(true));
    } else {
      this.pseudoFullscreen.set(true);
    }
  }

  protected onFullscreenChange(): void {
    const shell = this.shell()?.nativeElement;
    this.nativeFullscreen.set(!!shell && document.fullscreenElement === shell);
  }

  /* ------------------------------ Keyboard ------------------------------ */

  protected onShellKey(event: KeyboardEvent): void {
    this.handleKey(event);
  }

  /** Shortcuts also work when nothing is focused (like on YouTube), but never while typing elsewhere. */
  protected onDocumentKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target === document.body || target === document.documentElement) {
      this.handleKey(event);
    }
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey || !this.usable()) {
      if (event.key === 'Escape') {
        this.handleEscape();
      }
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) {
      return;
    }
    const onButton = !!target?.closest('button, a');

    switch (event.key) {
      case ' ':
        if (onButton) {
          return; // let the focused button activate normally
        }
        this.togglePlay();
        break;
      case 'k':
      case 'K':
        this.togglePlay();
        break;
      case 'ArrowLeft':
        this.seekBy(-SEEK_SMALL);
        break;
      case 'ArrowRight':
        this.seekBy(SEEK_SMALL);
        break;
      case 'j':
      case 'J':
        this.seekBy(-SEEK_BIG);
        break;
      case 'l':
      case 'L':
        this.seekBy(SEEK_BIG);
        break;
      case 'ArrowUp':
        this.applyVolume(this.volume() + 5);
        break;
      case 'ArrowDown':
        this.applyVolume(this.volume() - 5);
        break;
      case 'm':
      case 'M':
        this.toggleMute();
        break;
      case 'f':
      case 'F':
        this.toggleFullscreen();
        break;
      case '<':
        this.stepRate(-1);
        break;
      case '>':
        this.stepRate(1);
        break;
      case 'Home':
        this.seekTo(0);
        break;
      case '?':
        this.showShortcuts.update((v) => !v);
        break;
      case 'Escape':
        this.handleEscape();
        return;
      default:
        if (/^[0-9]$/.test(event.key) && this.shownDuration() > 0) {
          this.seekTo((this.shownDuration() * Number(event.key)) / 10);
          break;
        }
        return;
    }
    event.preventDefault();
  }

  private handleEscape(): void {
    if (this.showShortcuts()) {
      this.showShortcuts.set(false);
    } else if (this.pseudoFullscreen()) {
      this.pseudoFullscreen.set(false);
    }
  }

  /**
   * Clicking the video moves keyboard focus into YouTube's iframe, where our shortcuts
   * can't hear keys. The click itself has already reached YouTube, so pull focus back.
   */
  protected onWindowBlur(): void {
    setTimeout(() => {
      const active = document.activeElement;
      const shell = this.shell()?.nativeElement;
      if (shell && active instanceof HTMLIFrameElement && shell.contains(active)) {
        shell.focus({ preventScroll: true });
      }
    });
  }

  /* ------------------------------ Internals ------------------------------ */

  private poll(): void {
    const player = this.yt();
    if (!player || !this.ready() || this.failure()) {
      return;
    }
    const duration = player.getDuration();
    if (duration > 0 && duration !== this.duration()) {
      this.duration.set(duration);
    }

    let time = player.getCurrentTime();
    if (this.seekHold) {
      // Right after a seek the player may still report the old position for a moment.
      if (performance.now() > this.seekHold.until || Math.abs(time - this.seekHold.target) < 1.5) {
        this.seekHold = null;
      } else {
        time = this.seekHold.target;
      }
    }
    if (Math.abs(time - this.currentTime()) > 0.05) {
      this.currentTime.set(time);
    }

    const buffered = player.getVideoLoadedFraction();
    if (Math.abs(buffered - this.buffered()) > 0.005) {
      this.buffered.set(buffered);
    }

    if (this.state() === PlayerState.PLAYING) {
      this.emit('tick', time);
    }
  }

  private emit(type: PlaybackEventType, time: number): void {
    this.playback.emit({
      type,
      time,
      duration: this.duration() || this.durationHint(),
      rate: this.rate(),
    });
  }

  private fail(failure: PlayerFailure): void {
    clearTimeout(this.loadTimer);
    this.failure.set(failure);
    this.failed.emit(failure);
  }

  /** The IFrame API script can be blocked (ad-blockers, offline) without any event firing. */
  private armLoadTimeout(): void {
    clearTimeout(this.loadTimer);
    this.loadTimer = setTimeout(() => {
      if (!this.ready() && !this.failure()) {
        this.fail({
          code: 'LOAD_TIMEOUT',
          message:
            'The video player did not load. Check your connection or disable content blockers for this site.',
          retryable: true,
        });
      }
    }, LOAD_TIMEOUT_MS);
  }
}
