package com.example.courseplatform.course;

import java.util.List;

/** Response shapes of the catalogue endpoints (see docs/API.md). */
public final class CourseDtos {

    private CourseDtos() {}

    public record CourseSummary(
            Long id,
            String title,
            String description,
            String thumbnail,
            int sectionCount,
            int lessonCount,
            long totalDurationSeconds,
            boolean enrolled,
            int completedLessons,
            int progressPercent) {}

    public record CourseDetail(
            Long id,
            String title,
            String description,
            String thumbnail,
            boolean enrolled,
            int lessonCount,
            long totalDurationSeconds,
            List<SectionOutline> sections) {}

    public record SectionOutline(Long id, String title, int displayOrder, List<LessonOutline> lessons) {}

    public record LessonOutline(Long id, String title, String description, int durationSeconds, int displayOrder) {}
}
