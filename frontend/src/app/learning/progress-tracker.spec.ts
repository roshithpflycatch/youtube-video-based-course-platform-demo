import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProgressTransport } from '../core/course-api';
import { ProgressUpdateRequest, ProgressUpdateResponse } from '../core/models';
import { PlaybackEvent, PlaybackEventType } from '../player/playback-event';
import { response } from '../testing/fixtures';
import { PendingProgressStore } from './pending-progress-store';
import { ProgressTracker, SyncState } from './progress-tracker';

interface Call {
  lessonId: number;
  body: ProgressUpdateRequest;
  reply: Subject<ProgressUpdateResponse>;
}

function setup() {
  const calls: Call[] = [];
  const transport: ProgressTransport = {
    send: (lessonId, body) => {
      const reply = new Subject<ProgressUpdateResponse>();
      calls.push({ lessonId, body, reply });
      return reply;
    },
    sendKeepalive: vi.fn(),
  };
  const pending = new PendingProgressStore();
  const states: SyncState[] = [];
  let clock = 0;
  const onResponse = vi.fn();

  const create = () =>
    new ProgressTracker({
      lessonId: 7,
      userId: 1,
      transport,
      pending,
      onResponse,
      onSyncState: (s) => states.push(s),
      durationHint: 600,
      now: () => clock,
      listenToPage: false,
    });

  return {
    calls,
    transport,
    pending,
    states,
    onResponse,
    create,
    tracker: create(),
    /** Advance wall clock *and* timers by `ms`. */
    wait(ms: number) {
      clock += ms;
      vi.advanceTimersByTime(ms);
    },
  };
}

const ev = (type: PlaybackEventType, time: number, rate = 1): PlaybackEvent => ({
  type,
  time,
  duration: 600,
  rate,
});

/** Simulates `seconds` of natural playback starting at `from`, ticking every 250 ms. */
function play(t: ReturnType<typeof setup>, from: number, seconds: number, rate = 1): number {
  let time = from;
  for (let i = 0; i < seconds * 4; i++) {
    t.wait(250);
    time += 0.25 * rate;
    t.tracker.handle(ev('tick', time, rate));
  }
  return time;
}

describe('ProgressTracker', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('credits watched time for natural playback and saves on pause', () => {
    const t = setup();
    t.tracker.handle(ev('play', 0));
    const end = play(t, 0, 5);
    t.tracker.handle(ev('pause', end));

    expect(t.calls).toHaveLength(1);
    expect(t.calls[0].lessonId).toBe(7);
    expect(t.calls[0].body.position).toBeCloseTo(5, 1);
    expect(t.calls[0].body.watchedDelta).toBeCloseTo(5, 1);
    expect(t.calls[0].body.duration).toBe(600);
  });

  it('counts speed-adjusted playback (2x plays two video seconds per second)', () => {
    const t = setup();
    t.tracker.handle(ev('play', 0, 2));
    const end = play(t, 0, 4, 2);
    t.tracker.handle(ev('pause', end, 2));

    expect(t.calls[0].body.watchedDelta).toBeCloseTo(8, 1);
  });

  it('does not credit a seek to the end as watching', () => {
    const t = setup();
    t.tracker.handle(ev('play', 0));
    play(t, 0, 2);
    t.tracker.handle(ev('seek', 580)); // learner drags to the end
    t.wait(250);
    t.tracker.handle(ev('tick', 580.25));
    t.tracker.handle(ev('pause', 580.25));

    const body = t.calls[0].body;
    expect(body.position).toBeCloseTo(580.3, 0);
    expect(body.watchedDelta).toBeLessThan(2.6); // only the ~2.25 s really played
  });

  it('ignores an unannounced jump between two ticks', () => {
    const t = setup();
    t.tracker.handle(ev('play', 0));
    t.wait(250);
    t.tracker.handle(ev('tick', 0.25));
    t.wait(250);
    t.tracker.handle(ev('tick', 400)); // jumped, not played
    t.tracker.handle(ev('pause', 400));

    expect(t.calls[0].body.watchedDelta).toBeLessThan(1);
  });

  it('saves every 10 seconds while playing', () => {
    const t = setup();
    t.tracker.handle(ev('play', 0));
    play(t, 0, 9);
    expect(t.calls).toHaveLength(0);
    play(t, 9, 2);
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0].body.watchedDelta).toBeGreaterThan(8);
  });

  it('never has two requests in flight and coalesces changes into one follow-up', () => {
    const t = setup();
    t.tracker.handle(ev('play', 0));
    let time = play(t, 0, 3);
    t.tracker.handle(ev('pause', time));
    expect(t.calls).toHaveLength(1); // first request is now in flight (no reply yet)

    t.tracker.handle(ev('play', time));
    time = play(t, time, 2);
    t.tracker.handle(ev('pause', time));
    t.tracker.flush();
    t.tracker.flush();
    expect(t.calls).toHaveLength(1); // still just the one

    t.calls[0].reply.next(response(7));
    t.calls[0].reply.complete();
    expect(t.calls).toHaveLength(2); // exactly one follow-up
    expect(t.calls[1].body.watchedDelta).toBeCloseTo(2, 1);
    expect(t.calls[1].body.position).toBeCloseTo(5, 1);
    expect(t.onResponse).toHaveBeenCalledTimes(1);
  });

  it('sends the ended flag with the final position', () => {
    const t = setup();
    t.tracker.handle(ev('play', 590));
    t.tracker.handle(ev('ended', 600));

    expect(t.calls[0].body.ended).toBe(true);
    expect(t.calls[0].body.position).toBe(600);
  });

  it('keeps unsent time after a network failure, parks it, and retries with back-off', () => {
    const t = setup();
    t.tracker.handle(ev('play', 0));
    const end = play(t, 0, 4);
    t.tracker.handle(ev('pause', end));
    t.calls[0].reply.error(new HttpErrorResponse({ status: 0 }));

    expect(t.states).toContain('offline');
    expect(t.pending.all(1)).toHaveLength(1);
    expect(t.pending.all(1)[0].watchedDelta).toBeCloseTo(4, 1);

    t.wait(1900);
    expect(t.calls).toHaveLength(1); // back-off not elapsed
    t.wait(200);
    expect(t.calls).toHaveLength(2); // retried after ~2 s
    expect(t.calls[1].body.watchedDelta).toBeCloseTo(4, 1); // nothing lost

    t.calls[1].reply.next(response(7));
    expect(t.pending.all(1)).toHaveLength(0);
    expect(t.states.at(-1)).toBe('saved');
  });

  it('stops retrying after a permanent 4xx rejection', () => {
    const t = setup();
    t.tracker.handle(ev('play', 0));
    t.tracker.handle(ev('pause', 3));
    t.calls[0].reply.error(new HttpErrorResponse({ status: 403 }));

    t.wait(120_000);
    expect(t.calls).toHaveLength(1);
    expect(t.states.at(-1)).toBe('error');
  });

  it('delivers progress a previous session could not send', async () => {
    const t = setup();
    t.pending.put(1, { lessonId: 7, position: 321, watchedDelta: 42, duration: 600, ended: false, savedAt: 0 });

    t.create();
    await Promise.resolve(); // leftover flush is queued as a microtask

    expect(t.calls).toHaveLength(1);
    expect(t.calls[0].body.position).toBe(321);
    expect(t.calls[0].body.watchedDelta).toBe(42);
    expect(t.pending.all(1)).toHaveLength(0);
  });

  it('flushes on dispose and uses keepalive when the page is hiding', () => {
    const t = setup();
    t.tracker.handle(ev('play', 0));
    const end = play(t, 0, 3);
    t.tracker.flush(true);
    expect(t.transport.sendKeepalive).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ watchedDelta: expect.closeTo(3, 1), position: expect.closeTo(3, 0) }),
    );

    t.tracker.handle(ev('seek', end + 30));
    t.tracker.dispose();
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0].body.position).toBeCloseTo(33, 0);
  });
});
