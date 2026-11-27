package com.example.courseplatform.progress;

import com.example.courseplatform.config.AppProperties;
import java.time.Duration;
import java.time.Instant;

/**
 * The rules that turn player heartbeats into lesson progress. Pure (no I/O, no clock) so they can be unit tested.
 *
 * <ul>
 *   <li>{@code lastWatchedPosition = floor(clamp(position, 0, duration))}</li>
 *   <li>watch time is <em>credited</em>, not trusted: {@code min(delta, elapsed * maxRate * tolerance + slack,
 *       maxCredit, duration - alreadyWatched)}; seeking to the end therefore earns nothing</li>
 *   <li>COMPLETED (sticky) once {@code position >= threshold * duration} and
 *       {@code watched >= minWatchedRatio * duration}</li>
 * </ul>
 */
public final class ProgressPolicy {

    private final AppProperties.Progress config;

    public ProgressPolicy(AppProperties.Progress config) {
        this.config = config;
    }

    public double completionThreshold() {
        return config.completionThreshold();
    }

    /**
     * @param previous        current stored progress, or {@code null} when the learner has never watched the lesson
     * @param durationSeconds effective lesson duration in seconds ({@code <= 0} when unknown)
     */
    public ProgressSnapshot apply(ProgressSnapshot previous, int durationSeconds, Heartbeat heartbeat, Instant now) {
        ProgressSnapshot prev = previous == null ? ProgressSnapshot.EMPTY : previous;
        boolean knownDuration = durationSeconds > 0;

        double position = Math.max(0, heartbeat.position());
        if (heartbeat.ended() && knownDuration) {
            position = durationSeconds;
        }
        if (knownDuration) {
            position = Math.min(position, durationSeconds);
        }

        double watched = prev.watchedDuration() + credit(prev, durationSeconds, heartbeat.watchedDelta(), now);

        double percentage = knownDuration ? Math.min(100.0, watched / durationSeconds * 100.0) : 0.0;

        boolean completed = prev.completed() || (knownDuration
                && position >= config.completionThreshold() * durationSeconds
                && watched >= config.minWatchedRatio() * durationSeconds);

        ProgressStatus status;
        Instant completedAt = prev.completedAt();
        if (completed) {
            status = ProgressStatus.COMPLETED;
            percentage = 100.0;
            if (completedAt == null) {
                completedAt = now;
            }
        } else {
            status = position > 0 || watched > 0 ? ProgressStatus.IN_PROGRESS : ProgressStatus.NOT_STARTED;
        }

        return new ProgressSnapshot(status, (int) Math.floor(position), watched, percentage, completedAt, now);
    }

    /** Seconds of watch time the server is willing to add for this heartbeat. */
    double credit(ProgressSnapshot prev, int durationSeconds, double requestedDelta, Instant now) {
        double credit = Math.max(0, requestedDelta);
        credit = Math.min(credit, config.maxCreditPerHeartbeat());
        if (prev.lastWatchedAt() != null) {
            double elapsed = Math.max(0, Duration.between(prev.lastWatchedAt(), now).toMillis() / 1000.0);
            credit = Math.min(credit, elapsed * config.maxPlaybackRate() * config.clockTolerance()
                    + config.slackSeconds());
        }
        if (durationSeconds > 0) {
            credit = Math.min(credit, Math.max(0, durationSeconds - prev.watchedDuration()));
        }
        return credit;
    }

    /** What the player reported. */
    public record Heartbeat(double position, double watchedDelta, boolean ended) {}
}
