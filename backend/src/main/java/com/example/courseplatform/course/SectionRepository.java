package com.example.courseplatform.course;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface SectionRepository extends JpaRepository<Section, Long> {

    List<Section> findByCourseIdOrderByDisplayOrderAscIdAsc(Long courseId);

    /** Section/lesson/duration totals per course in a single aggregate query. */
    @Query("""
            select new com.example.courseplatform.course.CourseStats(
                s.course.id, count(distinct s.id), count(l.id), coalesce(sum(l.durationSeconds), 0L))
            from Section s left join s.lessons l
            group by s.course.id
            """)
    List<CourseStats> statsPerCourse();
}
