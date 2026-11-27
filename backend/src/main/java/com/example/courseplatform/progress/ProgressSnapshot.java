package com.example.courseplatform.progress;

import java.time.Instant;

/** Immutable view of a user's progress on one lesson (the pure counterpart of {@link UserLessonProgress}). */
public record ProgressSnapshot(
        ProgressStatus status,
        int lastWatchedPosition,
        double watchedDuration,
        double completionPercentage,
        Instant completedAt,
        Instant lastWatchedAt) {

    public static final ProgressSnapshot EMPTY = new ProgressSnapshot(ProgressStatus.NOT_STARTED, 0, 0, 0, null, null);

    public boolean completed() {
        return status == ProgressStatus.COMPLETED;
    }
}
