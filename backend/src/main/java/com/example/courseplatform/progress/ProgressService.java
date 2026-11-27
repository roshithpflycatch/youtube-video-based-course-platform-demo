package com.example.courseplatform.progress;

import com.example.courseplatform.common.error.ApiException;
import com.example.courseplatform.course.EnrollmentRepository;
import com.example.courseplatform.course.Lesson;
import com.example.courseplatform.course.LessonRepository;
import com.example.courseplatform.progress.ProgressDtos.CourseProgress;
import com.example.courseplatform.progress.ProgressDtos.LessonProgress;
import com.example.courseplatform.progress.ProgressDtos.ProgressUpdateRequest;
import com.example.courseplatform.progress.ProgressDtos.ProgressUpdateResponse;
import com.example.courseplatform.user.UserRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Reads and records a learner's per-lesson progress. A user can only ever touch their own rows (the user id comes
 * from the authenticated token) and only for courses they are enrolled in.
 */
@Service
public class ProgressService {

    private static final Logger log = LoggerFactory.getLogger(ProgressService.class);
    private static final int MAX_ATTEMPTS = 5;
    private static final int MAX_LESSON_SECONDS = 24 * 60 * 60;

    private final LessonRepository lessons;
    private final EnrollmentRepository enrollments;
    private final UserLessonProgressRepository progressRepository;
    private final UserRepository users;
    private final ProgressPolicy policy;
    private final Clock clock;
    private final TransactionTemplate writeTx;
    private final TransactionTemplate readTx;

    public ProgressService(LessonRepository lessons, EnrollmentRepository enrollments,
            UserLessonProgressRepository progressRepository, UserRepository users, ProgressPolicy policy,
            Clock clock, PlatformTransactionManager transactionManager) {
        this.lessons = lessons;
        this.enrollments = enrollments;
        this.progressRepository = progressRepository;
        this.users = users;
        this.policy = policy;
        this.clock = clock;
        this.writeTx = new TransactionTemplate(transactionManager);
        this.readTx = new TransactionTemplate(transactionManager);
        this.readTx.setReadOnly(true);
    }

    public LessonProgress get(long userId, long lessonId) {
        return readTx.execute(status -> {
            Access access = requireAccess(userId, lessonId);
            ProgressSnapshot snapshot = progressRepository.findByUserIdAndLessonId(userId, lessonId)
                    .map(UserLessonProgress::toSnapshot).orElse(ProgressSnapshot.EMPTY);
            return LessonProgress.of(access.lesson().getId(), snapshot);
        });
    }

    /**
     * Applies one player heartbeat. Retries (new transaction each time) when another request - a second tab or
     * device - changed the same row, or inserted it first, between our read and our write.
     */
    public ProgressUpdateResponse record(long userId, long lessonId, ProgressUpdateRequest request) {
        for (int attempt = 1; ; attempt++) {
            try {
                return writeTx.execute(status -> doRecord(userId, lessonId, request));
            } catch (OptimisticLockingFailureException | DataIntegrityViolationException
                    | PessimisticLockingFailureException contention) {
                if (attempt >= MAX_ATTEMPTS) {
                    throw contention;
                }
                log.debug("Progress write contention (attempt {}), retrying", attempt);
                backOff(attempt);
            }
        }
    }

    /** Small jittered pause so competing writers do not collide again in lock-step. */
    private static void backOff(int attempt) {
        try {
            Thread.sleep(ThreadLocalRandom.current().nextLong(5, 25) * attempt);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private ProgressUpdateResponse doRecord(long userId, long lessonId, ProgressUpdateRequest request) {
        Access access = requireAccess(userId, lessonId);
        Lesson lesson = access.lesson();

        // The stored duration is authoritative; the player's report is only used to fill in an unknown one.
        if (lesson.getDurationSeconds() <= 0 && request.duration() != null) {
            lesson.setDurationSeconds((int) Math.min(MAX_LESSON_SECONDS, Math.round(request.duration())));
        }

        UserLessonProgress row = progressRepository.findByUserIdAndLessonId(userId, lessonId)
                .orElseGet(() -> new UserLessonProgress(users.getReferenceById(userId), lesson));
        ProgressSnapshot before = row.getId() == null ? null : row.toSnapshot();

        Instant now = clock.instant();
        ProgressSnapshot after = policy.apply(before, lesson.getDurationSeconds(),
                new ProgressPolicy.Heartbeat(request.position(),
                        request.watchedDelta() == null ? 0 : request.watchedDelta(),
                        Boolean.TRUE.equals(request.ended())),
                now);
        row.apply(after);
        progressRepository.saveAndFlush(row);

        boolean newlyCompleted = after.completed() && (before == null || !before.completed());
        Set<Long> completed = new HashSet<>(access.completedIds());
        if (after.completed()) {
            completed.add(lessonId);
        }
        Long nextLessonId = null;
        if (newlyCompleted) {
            List<Long> ordered = access.orderedLessonIds();
            int index = ordered.indexOf(lessonId);
            if (index >= 0 && index + 1 < ordered.size()) {
                nextLessonId = ordered.get(index + 1);
            }
        }
        return new ProgressUpdateResponse(LessonProgress.of(lessonId, after),
                CourseProgress.of(completed.size(), access.orderedLessonIds().size()), newlyCompleted, nextLessonId);
    }

    /** 404 unknown lesson, 403 not enrolled. Must run inside a transaction. */
    private Access requireAccess(long userId, long lessonId) {
        Lesson lesson = lessons.findWithCourse(lessonId)
                .orElseThrow(() -> ApiException.notFound("Lesson not found."));
        Long courseId = lesson.getSection().getCourse().getId();
        if (!enrollments.existsByUserIdAndCourseId(userId, courseId)) {
            throw ApiException.notEnrolled();
        }
        List<Long> orderedIds = lessons.findAllInCourseOrder(courseId).stream().map(Lesson::getId).toList();
        Set<Long> completedIds = progressRepository.findLessonIdsInCourseWithStatus(userId, courseId,
                ProgressStatus.COMPLETED);
        return new Access(lesson, orderedIds, completedIds);
    }

    private record Access(Lesson lesson, List<Long> orderedLessonIds, Set<Long> completedIds) {}
}
