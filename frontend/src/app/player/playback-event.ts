/** Numeric YT.PlayerState values (the global `YT` enum only exists after the API script loads). */
export const PlayerState = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const;

/**
 * Domain events emitted by <app-video-player>. The progress tracker consumes these
 * without knowing anything about YouTube.
 *  - `tick`     every ~250 ms while playing
 *  - `seek`     the learner jumped to `time` (our seek bar, shortcuts or ±10 s buttons)
 */
export type PlaybackEventType = 'play' | 'pause' | 'buffering' | 'seek' | 'ended' | 'tick';

export interface PlaybackEvent {
  type: PlaybackEventType;
  /** Current position in seconds. */
  time: number;
  /** Video duration in seconds (0 if not yet known). */
  duration: number;
  /** Current playback speed. */
  rate: number;
}

export interface PlayerFailure {
  code: number | 'LOAD_TIMEOUT';
  message: string;
  /** A retry might help (network / transient) as opposed to permanently unavailable videos. */
  retryable: boolean;
}

/** Maps YouTube IFrame API error codes to friendly text. */
export function describePlayerError(code: number): PlayerFailure {
  switch (code) {
    case 2:
      return { code, message: 'This lesson has an invalid video link.', retryable: false };
    case 5:
      return {
        code,
        message: 'Your browser could not play this video (HTML5 player error).',
        retryable: true,
      };
    case 100:
      return {
        code,
        message: 'This video is unavailable – it was removed or marked private.',
        retryable: false,
      };
    case 101:
    case 150:
      return {
        code,
        message: 'The video owner does not allow this video to be played here.',
        retryable: false,
      };
    case 153:
      return {
        code,
        message: 'The video host refused the request (a referrer is required). Check the site’s referrer policy.',
        retryable: false,
      };
    default:
      return { code, message: 'The video could not be loaded.', retryable: true };
  }
}
