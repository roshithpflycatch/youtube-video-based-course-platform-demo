package com.example.courseplatform.progress;

import com.example.courseplatform.course.CourseCount;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserLessonProgressRepository extends JpaRepository<UserLessonProgress, Long> {

    Optional<UserLessonProgress> findByUserIdAndLessonId(Long userId, Long lessonId);

    /** Every progress row of one user inside one course (lessons fetched, no N+1). */
    @Query("""
            select p from UserLessonProgress p join fetch p.lesson l
            where p.user.id = :userId and l.section.course.id = :courseId
            """)
    List<UserLessonProgress> findAllInCourse(@Param("userId") Long userId, @Param("courseId") Long courseId);

    @Query("""
            select l.id from UserLessonProgress p join p.lesson l
            where p.user.id = :userId and l.section.course.id = :courseId and p.status = :status
            """)
    Set<Long> findLessonIdsInCourseWithStatus(@Param("userId") Long userId, @Param("courseId") Long courseId,
            @Param("status") ProgressStatus status);

    /** Completed-lesson count per course for the catalogue. */
    @Query("""
            select new com.example.courseplatform.course.CourseCount(l.section.course.id, count(p.id))
            from UserLessonProgress p join p.lesson l
            where p.user.id = :userId and p.status = :status
            group by l.section.course.id
            """)
    List<CourseCount> countByCourse(@Param("userId") Long userId, @Param("status") ProgressStatus status);
}
