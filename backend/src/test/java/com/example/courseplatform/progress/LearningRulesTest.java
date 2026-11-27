package com.example.courseplatform.progress;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class LearningRulesTest {

    private static final List<Long> LESSONS = List.of(1L, 2L, 3L, 4L);

    private static ProgressSnapshot watched(ProgressStatus status, String at) {
        return new ProgressSnapshot(status, 30, 30, 10, status == ProgressStatus.COMPLETED ? Instant.parse(at) : null,
                Instant.parse(at));
    }

    @Test
    void resumesTheMostRecentlyWatchedUnfinishedLesson() {
        Map<Long, ProgressSnapshot> progress = Map.of(
                1L, watched(ProgressStatus.COMPLETED, "2026-01-01T10:00:00Z"),
                2L, watched(ProgressStatus.IN_PROGRESS, "2026-01-02T10:00:00Z"));

        assertThat(LearningRules.resumeLessonId(LESSONS, progress)).isEqualTo(2L);
    }

    @Test
    void resumesTheFirstUnfinishedLessonWhenNothingIsInProgress() {
        Map<Long, ProgressSnapshot> progress = Map.of(1L, watched(ProgressStatus.COMPLETED, "2026-01-01T10:00:00Z"));

        assertThat(LearningRules.resumeLessonId(LESSONS, progress)).isEqualTo(2L);
    }

    @Test
    void startsAtTheFirstLessonForANewLearner() {
        assertThat(LearningRules.resumeLessonId(LESSONS, Map.of())).isEqualTo(1L);
    }

    @Test
    void aFinishedCourseResumesAtTheMostRecentlyWatchedLesson() {
        Map<Long, ProgressSnapshot> progress = Map.of(
                1L, watched(ProgressStatus.COMPLETED, "2026-01-01T10:00:00Z"),
                2L, watched(ProgressStatus.COMPLETED, "2026-01-05T10:00:00Z"),
                3L, watched(ProgressStatus.COMPLETED, "2026-01-03T10:00:00Z"),
                4L, watched(ProgressStatus.COMPLETED, "2026-01-02T10:00:00Z"));

        assertThat(LearningRules.resumeLessonId(LESSONS, progress)).isEqualTo(2L);
    }

    @Test
    void resumesALessonThatWasJumpedToEvenIfEarlierOnesAreUnfinished() {
        Map<Long, ProgressSnapshot> progress = Map.of(3L, watched(ProgressStatus.IN_PROGRESS, "2026-01-09T10:00:00Z"));

        assertThat(LearningRules.resumeLessonId(LESSONS, progress)).isEqualTo(3L);
    }
}
