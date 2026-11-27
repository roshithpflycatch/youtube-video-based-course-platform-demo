import { Injectable, signal } from '@angular/core';
import { readJson, writeJson } from './safe-storage';

/**
 * What happens when a lesson finishes:
 *  - `off`:  stay on the lesson, show a "Next lesson" button.
 *  - `load`: load the next lesson (paused) after a short countdown.  (default)
 *  - `play`: load the next lesson and start playing it.
 */
export type AutoAdvance = 'off' | 'load' | 'play';

export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

interface Stored {
  autoAdvance: AutoAdvance;
  volume: number;
  muted: boolean;
  rate: number;
}

const KEY = 'ascend.prefs.v1';
const DEFAULTS: Stored = { autoAdvance: 'load', volume: 100, muted: false, rate: 1 };

/** Per-device learner preferences (playback + auto-advance), kept in localStorage. */
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private readonly initial: Stored = { ...DEFAULTS, ...(readJson<Partial<Stored>>(KEY) ?? {}) };

  readonly autoAdvance = signal<AutoAdvance>(this.initial.autoAdvance);
  readonly volume = signal(clamp(this.initial.volume, 0, 100));
  readonly muted = signal(this.initial.muted);
  readonly rate = signal(PLAYBACK_RATES.includes(this.initial.rate as never) ? this.initial.rate : 1);

  setAutoAdvance(mode: AutoAdvance): void {
    this.autoAdvance.set(mode);
    this.persist();
  }

  setVolume(volume: number): void {
    this.volume.set(clamp(Math.round(volume), 0, 100));
    this.persist();
  }

  setMuted(muted: boolean): void {
    this.muted.set(muted);
    this.persist();
  }

  setRate(rate: number): void {
    this.rate.set(rate);
    this.persist();
  }

  private persist(): void {
    writeJson(KEY, {
      autoAdvance: this.autoAdvance(),
      volume: this.volume(),
      muted: this.muted(),
      rate: this.rate(),
    } satisfies Stored);
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
}
