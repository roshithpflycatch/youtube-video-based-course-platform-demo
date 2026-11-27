import { Injectable } from '@angular/core';
import { readJson, removeKey, writeJson } from '../core/safe-storage';

/** Progress that could not reach the server yet (offline / server down). */
export interface PendingProgress {
  lessonId: number;
  position: number;
  watchedDelta: number;
  duration: number;
  ended: boolean;
  savedAt: number;
}

type Bucket = Record<string, PendingProgress>;

const key = (userId: number) => `ascend.pending-progress.v1.${userId}`;

/**
 * Tiny localStorage outbox, scoped per user. The tracker parks unsent progress here when a
 * request fails so it is retried next time the lesson (or the course) is opened.
 */
@Injectable({ providedIn: 'root' })
export class PendingProgressStore {
  all(userId: number): PendingProgress[] {
    return Object.values(readJson<Bucket>(key(userId)) ?? {});
  }

  put(userId: number, entry: PendingProgress): void {
    const bucket = readJson<Bucket>(key(userId)) ?? {};
    bucket[String(entry.lessonId)] = entry;
    writeJson(key(userId), bucket);
  }

  remove(userId: number, lessonId: number): void {
    const bucket = readJson<Bucket>(key(userId));
    if (!bucket || !(String(lessonId) in bucket)) {
      return;
    }
    delete bucket[String(lessonId)];
    if (Object.keys(bucket).length === 0) {
      removeKey(key(userId));
    } else {
      writeJson(key(userId), bucket);
    }
  }

  /** Reads and removes the entry for one lesson. */
  take(userId: number, lessonId: number): PendingProgress | null {
    const entry = readJson<Bucket>(key(userId))?.[String(lessonId)] ?? null;
    if (entry) {
      this.remove(userId, lessonId);
    }
    return entry;
  }
}
