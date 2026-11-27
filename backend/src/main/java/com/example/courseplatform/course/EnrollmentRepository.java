package com.example.courseplatform.course;

import java.util.Set;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EnrollmentRepository extends JpaRepository<Enrollment, Long> {

    boolean existsByUserIdAndCourseId(Long userId, Long courseId);

    @Query("select e.course.id from Enrollment e where e.user.id = :userId")
    Set<Long> findCourseIdsByUserId(@Param("userId") Long userId);
}
