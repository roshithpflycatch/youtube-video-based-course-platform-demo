import { Pipe, PipeTransform } from '@angular/core';

/** 1125 -> "18:45", 3723 -> "1:02:03". */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/** 2700 -> "45 min", 3900 -> "1 h 5 min", 30 -> "1 min". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Number.isFinite(totalSeconds) ? totalSeconds : 0);
  const minutes = Math.max(1, Math.round(s / 60));
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

@Pipe({ name: 'clock' })
export class ClockPipe implements PipeTransform {
  transform(seconds: number | null | undefined): string {
    return formatClock(seconds ?? 0);
  }
}

@Pipe({ name: 'duration' })
export class DurationPipe implements PipeTransform {
  transform(seconds: number | null | undefined): string {
    return formatDuration(seconds ?? 0);
  }
}
