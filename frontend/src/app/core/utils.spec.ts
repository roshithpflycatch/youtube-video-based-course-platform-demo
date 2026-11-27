import { describe, expect, it } from 'vitest';
import { safeReturnUrl } from '../auth/return-url';
import { resumePosition } from '../learning/lesson-view';
import { describePlayerError } from '../player/playback-event';
import { formatClock, formatDuration } from './format-time';

describe('formatClock', () => {
  it('formats minutes and hours', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(5)).toBe('0:05');
    expect(formatClock(1125)).toBe('18:45');
    expect(formatClock(3723)).toBe('1:02:03');
  });

  it('is defensive about bad input', () => {
    expect(formatClock(-4)).toBe('0:00');
    expect(formatClock(Number.NaN)).toBe('0:00');
    expect(formatClock(59.9)).toBe('0:59');
  });
});

describe('formatDuration', () => {
  it('rounds to friendly units', () => {
    expect(formatDuration(20)).toBe('1 min');
    expect(formatDuration(2700)).toBe('45 min');
    expect(formatDuration(3600)).toBe('1 h');
    expect(formatDuration(3900)).toBe('1 h 5 min');
  });
});

describe('resumePosition', () => {
  it('resumes exactly where the learner stopped (18:45)', () => {
    expect(resumePosition({ lastWatchedPosition: 1125 }, 1800)).toBe(1125);
  });

  it('starts from the beginning for tiny or finished positions', () => {
    expect(resumePosition({ lastWatchedPosition: 2 }, 1800)).toBe(0);
    expect(resumePosition({ lastWatchedPosition: 1795 }, 1800)).toBe(0);
  });
});

describe('safeReturnUrl', () => {
  it('only allows in-app paths', () => {
    expect(safeReturnUrl('/learn/1/lessons/2')).toBe('/learn/1/lessons/2');
    expect(safeReturnUrl('https://evil.example')).toBe('/courses');
    expect(safeReturnUrl('//evil.example')).toBe('/courses');
    expect(safeReturnUrl('/\\evil.example')).toBe('/courses');
    expect(safeReturnUrl(undefined)).toBe('/courses');
  });
});

describe('describePlayerError', () => {
  it('explains unavailable and restricted videos without offering pointless retries', () => {
    expect(describePlayerError(100)).toMatchObject({ retryable: false });
    expect(describePlayerError(101).message).toMatch(/owner/);
    expect(describePlayerError(150).retryable).toBe(false);
  });

  it('allows a retry for generic failures', () => {
    expect(describePlayerError(5).retryable).toBe(true);
    expect(describePlayerError(999).retryable).toBe(true);
  });
});
