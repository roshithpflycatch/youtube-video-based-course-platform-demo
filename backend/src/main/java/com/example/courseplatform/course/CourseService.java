package com.example.courseplatform.course;

import com.example.courseplatform.common.error.ApiException;
import com.example.courseplatform.course.CourseDtos.CourseDetail;
import com.example.courseplatform.course.CourseDtos.CourseSummary;
import com.example.courseplatform.course.CourseDtos.LessonOutline;
import com.example.courseplatform.course.CourseDtos.SectionOutline;
import com.example.courseplatform.progress.ProgressDtos.CourseProgress;
import com.example.courseplatform.progress.ProgressStatus;
import com.example.courseplatform.progress.UserLessonProgressRepository;
import com.example.courseplatform.user.User;
import com.example.courseplatform.user.UserRepository;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class CourseService {

    private final CourseRepository courses;
    private final SectionRepository sections;
    private final LessonRepository lessons;
    private final EnrollmentRepository enrollments;
    private final UserLessonProgressRepository progress;
    private final UserRepository users;
    private final TransactionTemplate tx;

    public CourseService(CourseRepository courses, SectionRepository sections, LessonRepository lessons,
            EnrollmentRepository enrollments, UserLessonProgressRepository progress, UserRepository users,
            PlatformTransactionManager transactionManager) {
        this.courses = courses;
        this.sections = sections;
        this.lessons = lessons;
        this.enrollments = enrollments;
        this.progress = progress;
        this.users = users;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Transactional(readOnly = true)
    public List<CourseSummary> list(long userId) {
        List<Course> all = courses.findAll(Sort.by("id"));
        Map<Long, CourseStats> stats = statsByCourse();
        Set<Long> enrolled = enrollments.findCourseIdsByUserId(userId);
        Map<Long, Long> completed = completedByCourse(userId);
        List<CourseSummary> result = new ArrayList<>(all.size());
        for (Course course : all) {
            result.add(summarize(course, stats.get(course.getId()), enrolled.contains(course.getId()),
                    completed.getOrDefault(course.getId(), 0L)));
        }
        return result;
    }

    @Transactional(readOnly = true)
    public CourseDetail detail(long courseId, long userId) {
        Course course = courses.findById(courseId).orElseThrow(() -> ApiException.notFound("Course not found."));
        List<Lesson> ordered = lessons.findAllInCourseOrder(courseId);
        Map<Long, List<LessonOutline>> bySection = new HashMap<>();
        long totalDuration = 0;
        for (Lesson l : ordered) {
            totalDuration += l.getDurationSeconds();
            bySection.computeIfAbsent(l.getSection().getId(), k -> new ArrayList<>()).add(new LessonOutline(
                    l.getId(), l.getTitle(), l.getDescription(), l.getDurationSeconds(), l.getDisplayOrder()));
        }
        List<SectionOutline> outline = new ArrayList<>();
        for (Section s : sections.findByCourseIdOrderByDisplayOrderAscIdAsc(courseId)) {
            outline.add(new SectionOutline(s.getId(), s.getTitle(), s.getDisplayOrder(),
                    bySection.getOrDefault(s.getId(), List.of())));
        }
        boolean enrolled = enrollments.existsByUserIdAndCourseId(userId, courseId);
        return new CourseDetail(course.getId(), course.getTitle(), course.getDescription(), course.getThumbnail(),
                enrolled, ordered.size(), totalDuration, outline);
    }

    /** Idempotent: enrolling twice (even concurrently) leaves exactly one enrolment. */
    public CourseSummary enroll(long courseId, long userId) {
        Course course = courses.findById(courseId).orElseThrow(() -> ApiException.notFound("Course not found."));
        if (!enrollments.existsByUserIdAndCourseId(userId, courseId)) {
            try {
                tx.executeWithoutResult(status -> {
                    User user = users.getReferenceById(userId);
                    enrollments.saveAndFlush(new Enrollment(user, course));
                });
            } catch (DataIntegrityViolationException alreadyEnrolled) {
                // lost the race against a concurrent enrol request: the learner is enrolled either way
            }
        }
        return summaryFor(course, userId);
    }

    @Transactional(readOnly = true)
    public CourseSummary summaryFor(Course course, long userId) {
        CourseStats stats = statsByCourse().get(course.getId());
        boolean enrolled = enrollments.existsByUserIdAndCourseId(userId, course.getId());
        long completed = completedByCourse(userId).getOrDefault(course.getId(), 0L);
        return summarize(course, stats, enrolled, completed);
    }

    private Map<Long, CourseStats> statsByCourse() {
        Map<Long, CourseStats> stats = new HashMap<>();
        sections.statsPerCourse().forEach(s -> stats.put(s.courseId(), s));
        return stats;
    }

    private Map<Long, Long> completedByCourse(long userId) {
        Map<Long, Long> completed = new LinkedHashMap<>();
        progress.countByCourse(userId, ProgressStatus.COMPLETED).forEach(c -> completed.put(c.courseId(), c.count()));
        return completed;
    }

    private static CourseSummary summarize(Course course, CourseStats stats, boolean enrolled, long completed) {
        int lessonCount = stats == null ? 0 : stats.lessonCount().intValue();
        int sectionCount = stats == null ? 0 : stats.sectionCount().intValue();
        long duration = stats == null ? 0 : stats.totalDurationSeconds();
        int done = enrolled ? (int) completed : 0;
        int percent = enrolled ? CourseProgress.of(done, lessonCount).percent() : 0;
        return new CourseSummary(course.getId(), course.getTitle(), course.getDescription(), course.getThumbnail(),
                sectionCount, lessonCount, duration, enrolled, done, percent);
    }
}
