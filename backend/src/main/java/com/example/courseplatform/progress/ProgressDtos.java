package com.example.courseplatform.progress;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.List;

/** Request/response shapes of the learning and progress endpoints (see docs/API.md). */
public final class ProgressDtos {

    private ProgressDtos() {}

    public record CourseProgress(int completedLessons, int totalLessons, int percent, boolean completed) {

        public static CourseProgress of(int completedLessons, int totalLessons) {
            // floor, so a course never reads 100% until every lesson is actually completed
            int percent = totalLessons == 0 ? 0 : (int) Math.floor(completedLessons * 100.0 / totalLessons);
            return new CourseProgress(completedLessons, totalLessons, percent,
                    totalLessons > 0 && completedLessons >= totalLessons);
        }
    }

    public record LessonProgress(
            Long lessonId,
            ProgressStatus status,
            int lastWatchedPosition,
            double watchedDuration,
            double completionPercentage,
            Instant completedAt,
            Instant lastWatchedAt) {

        public static LessonProgress of(Long lessonId, ProgressSnapshot s) {
            return new LessonProgress(lessonId, s.status(), s.lastWatchedPosition(), round1(s.watchedDuration()),
                    round1(s.completionPercentage()), s.completedAt(), s.lastWatchedAt());
        }
    }

    public record LearningCourse(
            Long id,
            String title,
            String description,
            String thumbnail,
            double completionThreshold,
            CourseProgress progress,
            Long resumeLessonId,
            List<LearningSection> sections) {}

    public record LearningSection(Long id, String title, int displayOrder, List<LearningLesson> lessons) {}

    public record LearningLesson(
            Long id,
            Long sectionId,
            String title,
            String description,
            String youtubeVideoId,
            int durationSeconds,
            int displayOrder,
            ProgressStatus status,
            int lastWatchedPosition,
            double watchedDuration,
            double completionPercentage,
            Instant completedAt,
            Instant lastWatchedAt) {}

    public record ProgressUpdateRequest(
            @NotNull @DecimalMin("0") @DecimalMax("864000") Double position,
            @DecimalMin("0") @DecimalMax("864000") Double watchedDelta,
            @DecimalMin("1") @DecimalMax("86400") Double duration,
            Boolean ended) {}

    public record ProgressUpdateResponse(
            LessonProgress progress,
            CourseProgress courseProgress,
            boolean newlyCompleted,
            Long nextLessonId) {}

    static double round1(double value) {
        return Math.round(value * 10.0) / 10.0;
    }
}
