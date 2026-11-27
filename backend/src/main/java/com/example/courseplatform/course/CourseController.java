package com.example.courseplatform.course;

import com.example.courseplatform.auth.CurrentUser;
import com.example.courseplatform.course.CourseDtos.CourseDetail;
import com.example.courseplatform.course.CourseDtos.CourseSummary;
import com.example.courseplatform.progress.LearningService;
import com.example.courseplatform.progress.ProgressDtos.LearningCourse;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/courses")
public class CourseController {

    private final CourseService courseService;
    private final LearningService learningService;

    public CourseController(CourseService courseService, LearningService learningService) {
        this.courseService = courseService;
        this.learningService = learningService;
    }

    @GetMapping
    public List<CourseSummary> list(@AuthenticationPrincipal Jwt jwt) {
        return courseService.list(CurrentUser.id(jwt));
    }

    @GetMapping("/{courseId}")
    public CourseDetail detail(@PathVariable Long courseId, @AuthenticationPrincipal Jwt jwt) {
        return courseService.detail(courseId, CurrentUser.id(jwt));
    }

    @PostMapping("/{courseId}/enroll")
    public CourseSummary enroll(@PathVariable Long courseId, @AuthenticationPrincipal Jwt jwt) {
        return courseService.enroll(courseId, CurrentUser.id(jwt));
    }

    @GetMapping("/{courseId}/learn")
    public LearningCourse learn(@PathVariable Long courseId, @AuthenticationPrincipal Jwt jwt) {
        return learningService.learn(courseId, CurrentUser.id(jwt));
    }
}
