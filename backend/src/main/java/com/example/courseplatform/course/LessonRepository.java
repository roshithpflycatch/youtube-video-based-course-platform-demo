package com.example.courseplatform.course;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface LessonRepository extends JpaRepository<Lesson, Long> {

    /** All lessons of a course in course order (section order, then lesson order). Sections are fetched too. */
    @Query("""
            select l from Lesson l join fetch l.section s
            where s.course.id = :courseId
            order by s.displayOrder, s.id, l.displayOrder, l.id
            """)
    List<Lesson> findAllInCourseOrder(@Param("courseId") Long courseId);

    @Query("""
            select l from Lesson l join fetch l.section s join fetch s.course
            where l.id = :lessonId
            """)
    Optional<Lesson> findWithCourse(@Param("lessonId") Long lessonId);
}
