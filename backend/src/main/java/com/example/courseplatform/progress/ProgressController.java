package com.example.courseplatform.progress;

import com.example.courseplatform.auth.CurrentUser;
import com.example.courseplatform.progress.ProgressDtos.LessonProgress;
import com.example.courseplatform.progress.ProgressDtos.ProgressUpdateRequest;
import com.example.courseplatform.progress.ProgressDtos.ProgressUpdateResponse;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/lessons/{lessonId}/progress")
public class ProgressController {

    private final ProgressService progressService;

    public ProgressController(ProgressService progressService) {
        this.progressService = progressService;
    }

    @GetMapping
    public LessonProgress get(@PathVariable Long lessonId, @AuthenticationPrincipal Jwt jwt) {
        return progressService.get(CurrentUser.id(jwt), lessonId);
    }

    @PostMapping
    public ProgressUpdateResponse record(@PathVariable Long lessonId, @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody ProgressUpdateRequest request) {
        return progressService.record(CurrentUser.id(jwt), lessonId, request);
    }
}
