package com.example.courseplatform.course;

/** Aggregate numbers for one course (result of a JPQL constructor expression). */
public record CourseStats(Long courseId, Long sectionCount, Long lessonCount, Long totalDurationSeconds) {}
