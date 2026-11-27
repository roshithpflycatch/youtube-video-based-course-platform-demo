package com.example.courseplatform.progress;

import com.example.courseplatform.course.Lesson;
import com.example.courseplatform.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.persistence.Version;
import java.time.Instant;

/** One row per (user, lesson). All fields except the identity are derived from heartbeats by {@link ProgressPolicy}. */
@Entity
@Table(name = "user_lesson_progress", uniqueConstraints = @UniqueConstraint(name = "uk_progress_user_lesson",
        columnNames = {"user_id", "lesson_id"}))
public class UserLessonProgress {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Version
    private long version;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lesson_id", nullable = false)
    private Lesson lesson;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ProgressStatus status = ProgressStatus.NOT_STARTED;

    @Column(name = "last_watched_position", nullable = false)
    private int lastWatchedPosition;

    @Column(name = "watched_duration", nullable = false)
    private double watchedDuration;

    @Column(name = "completion_percentage", nullable = false)
    private double completionPercentage;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "last_watched_at")
    private Instant lastWatchedAt;

    protected UserLessonProgress() {}

    public UserLessonProgress(User user, Lesson lesson) {
        this.user = user;
        this.lesson = lesson;
    }

    public ProgressSnapshot toSnapshot() {
        return new ProgressSnapshot(status, lastWatchedPosition, watchedDuration, completionPercentage,
                completedAt, lastWatchedAt);
    }

    public void apply(ProgressSnapshot snapshot) {
        this.status = snapshot.status();
        this.lastWatchedPosition = snapshot.lastWatchedPosition();
        this.watchedDuration = snapshot.watchedDuration();
        this.completionPercentage = snapshot.completionPercentage();
        this.completedAt = snapshot.completedAt();
        this.lastWatchedAt = snapshot.lastWatchedAt();
    }

    public Long getId() { return id; }
    public User getUser() { return user; }
    public Lesson getLesson() { return lesson; }
    public ProgressStatus getStatus() { return status; }
    public int getLastWatchedPosition() { return lastWatchedPosition; }
    public double getWatchedDuration() { return watchedDuration; }
    public double getCompletionPercentage() { return completionPercentage; }
    public Instant getCompletedAt() { return completedAt; }
    public Instant getLastWatchedAt() { return lastWatchedAt; }
}
