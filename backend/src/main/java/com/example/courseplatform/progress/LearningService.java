package com.example.courseplatform.progress;

import com.example.courseplatform.common.error.ApiException;
import com.example.courseplatform.config.AppProperties;
import com.example.courseplatform.course.Course;
import com.example.courseplatform.course.CourseRepository;
import com.example.courseplatform.course.EnrollmentRepository;
import com.example.courseplatform.course.Lesson;
import com.example.courseplatform.course.LessonRepository;
import com.example.courseplatform.course.Section;
import com.example.courseplatform.course.SectionRepository;
import com.example.courseplatform.progress.ProgressDtos.CourseProgress;
import com.example.courseplatform.progress.ProgressDtos.LearningCourse;
import com.example.courseplatform.progress.ProgressDtos.LearningLesson;
import com.example.courseplatform.progress.ProgressDtos.LearningSection;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Builds the "player view" of a course: every lesson with the caller's progress. */
@Service
public class LearningService {

    private final CourseRepository courses;
    private final SectionRepository sections;
    private final LessonRepository lessons;
    private final EnrollmentRepository enrollments;
    private final UserLessonProgressRepository progressRepository;
    private final AppProperties properties;

    public LearningService(CourseRepository courses, SectionRepository sections, LessonRepository lessons,
            EnrollmentRepository enrollments, UserLessonProgressRepository progressRepository,
            AppProperties properties) {
        this.courses = courses;
        this.sections = sections;
        this.lessons = lessons;
        this.enrollments = enrollments;
        this.progressRepository = progressRepository;
        this.properties = properties;
    }

    @Transactional(readOnly = true)
    public LearningCourse learn(long courseId, long userId) {
        Course course = courses.findById(courseId).orElseThrow(() -> ApiException.notFound("Course not found."));
        if (!enrollments.existsByUserIdAndCourseId(userId, courseId)) {
            throw ApiException.notEnrolled();
        }

        List<Lesson> ordered = lessons.findAllInCourseOrder(courseId);
        List<Long> orderedIds = ordered.stream().map(Lesson::getId).toList();

        Map<Long, ProgressSnapshot> progressByLesson = new HashMap<>();
        Set<Long> completedIds = new HashSet<>();
        for (UserLessonProgress p : progressRepository.findAllInCourse(userId, courseId)) {
            progressByLesson.put(p.getLesson().getId(), p.toSnapshot());
            if (p.getStatus() == ProgressStatus.COMPLETED) {
                completedIds.add(p.getLesson().getId());
            }
        }

        Map<Long, List<LearningLesson>> bySection = new LinkedHashMap<>();
        for (Lesson l : ordered) {
            ProgressSnapshot p = progressByLesson.getOrDefault(l.getId(), ProgressSnapshot.EMPTY);
            bySection.computeIfAbsent(l.getSection().getId(), k -> new ArrayList<>()).add(new LearningLesson(
                    l.getId(), l.getSection().getId(), l.getTitle(), l.getDescription(),
                    l.getYoutubeVideoId(), l.getDurationSeconds(), l.getDisplayOrder(),
                    p.status(), p.lastWatchedPosition(), ProgressDtos.round1(p.watchedDuration()),
                    ProgressDtos.round1(p.completionPercentage()), p.completedAt(), p.lastWatchedAt()));
        }

        List<LearningSection> outline = new ArrayList<>();
        for (Section s : sections.findByCourseIdOrderByDisplayOrderAscIdAsc(courseId)) {
            outline.add(new LearningSection(s.getId(), s.getTitle(), s.getDisplayOrder(),
                    bySection.getOrDefault(s.getId(), List.of())));
        }

        return new LearningCourse(course.getId(), course.getTitle(), course.getDescription(), course.getThumbnail(),
                properties.progress().completionThreshold(),
                CourseProgress.of(completedIds.size(), ordered.size()),
                LearningRules.resumeLessonId(orderedIds, progressByLesson), outline);
    }
}
