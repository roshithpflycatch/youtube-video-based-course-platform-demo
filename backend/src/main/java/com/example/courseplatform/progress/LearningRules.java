package com.example.courseplatform.progress;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/** Pure rules about lesson ordering: where a learner should resume. Every lesson is always open. */
public final class LearningRules {

    private LearningRules() {}

    /**
     * 1. the not-completed lesson watched most recently; 2. else the first not-completed lesson;
     * 3. else (course finished) the most recently watched lesson; 4. else the first lesson.
     */
    public static Long resumeLessonId(List<Long> orderedLessonIds, Map<Long, ProgressSnapshot> progressByLesson) {
        Long bestRecent = null;
        Instant bestAt = null;
        Long firstOpen = null;
        for (Long id : orderedLessonIds) {
            ProgressSnapshot p = progressByLesson.get(id);
            boolean done = p != null && p.completed();
            if (!done) {
                if (firstOpen == null) {
                    firstOpen = id;
                }
                if (p != null && p.lastWatchedAt() != null && (bestAt == null || p.lastWatchedAt().isAfter(bestAt))) {
                    bestAt = p.lastWatchedAt();
                    bestRecent = id;
                }
            }
        }
        if (bestRecent != null) {
            return bestRecent;
        }
        if (firstOpen != null) {
            return firstOpen;
        }
        Long lastWatched = null;
        Instant lastAt = null;
        for (Long id : orderedLessonIds) {
            ProgressSnapshot p = progressByLesson.get(id);
            if (p != null && p.lastWatchedAt() != null && (lastAt == null || p.lastWatchedAt().isAfter(lastAt))) {
                lastAt = p.lastWatchedAt();
                lastWatched = id;
            }
        }
        if (lastWatched != null) {
            return lastWatched;
        }
        return orderedLessonIds.isEmpty() ? null : orderedLessonIds.get(0);
    }
}
