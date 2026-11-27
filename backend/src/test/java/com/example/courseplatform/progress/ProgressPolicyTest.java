package com.example.courseplatform.progress;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import com.example.courseplatform.config.AppProperties;
import com.example.courseplatform.progress.ProgressPolicy.Heartbeat;
import java.time.Instant;
import org.junit.jupiter.api.Test;

/** Pure rule tests: no Spring, no database, no real clock. */
class ProgressPolicyTest {

    private static final int DURATION = 1000;
    private static final Instant T0 = Instant.parse("2026-01-01T10:00:00Z");

    private final ProgressPolicy policy = new ProgressPolicy(new AppProperties.Progress(0.9, 0.7, 2.0, 1.25, 2, 120));

    private static Heartbeat hb(double position, double delta) {
        return new Heartbeat(position, delta, false);
    }

    @Test
    void seekingStraightToTheEndDoesNotComplete() {
        ProgressSnapshot s = policy.apply(null, DURATION, hb(DURATION, 0), T0);

        assertThat(s.status()).isEqualTo(ProgressStatus.IN_PROGRESS);
        assertThat(s.lastWatchedPosition()).isEqualTo(DURATION);
        assertThat(s.watchedDuration()).isZero();
        assertThat(s.completedAt()).isNull();
    }

    @Test
    void endedFlagWithoutWatchTimeDoesNotComplete() {
        ProgressSnapshot s = policy.apply(null, DURATION, new Heartbeat(5, 5, true), T0);

        assertThat(s.status()).isEqualTo(ProgressStatus.IN_PROGRESS);
        assertThat(s.lastWatchedPosition()).isEqualTo(DURATION);
        assertThat(s.watchedDuration()).isEqualTo(5);
    }

    @Test
    void seekingToTheEndAfterWatchingTooLittleDoesNotComplete() {
        ProgressSnapshot s = policy.apply(null, DURATION, hb(10, 10), T0);
        s = policy.apply(s, DURATION, hb(DURATION, 0), T0.plusSeconds(10));

        assertThat(s.completed()).isFalse();
        assertThat(s.watchedDuration()).isEqualTo(10);
    }

    @Test
    void normalWatchingCompletesExactlyAtTheThreshold() {
        ProgressSnapshot s = null;
        Instant now = T0;
        for (int second = 10; second <= 880; second += 10) {
            s = policy.apply(s, DURATION, hb(second, 10), now);
            now = now.plusSeconds(10);
            assertThat(s.completed()).as("not yet complete at %ds", second).isFalse();
        }
        assertThat(s.status()).isEqualTo(ProgressStatus.IN_PROGRESS);

        // 89th heartbeat lands on 890s (below 90%), the 90th on 900s (== threshold)
        s = policy.apply(s, DURATION, hb(890, 10), now);
        assertThat(s.completed()).isFalse();
        now = now.plusSeconds(10);
        s = policy.apply(s, DURATION, hb(900, 10), now);

        assertThat(s.status()).isEqualTo(ProgressStatus.COMPLETED);
        assertThat(s.completedAt()).isEqualTo(now);
        assertThat(s.completionPercentage()).isEqualTo(100.0);
    }

    @Test
    void skippingAnIntroStillCompletesOnceEnoughWasWatched() {
        // seek to 300s, then watch the remaining 700s (exactly the 70% minimum)
        ProgressSnapshot s = null;
        Instant now = T0;
        for (int second = 310; second <= 990; second += 10) {
            s = policy.apply(s, DURATION, hb(second, 10), now);
            now = now.plusSeconds(10);
        }
        assertThat(s.watchedDuration()).isEqualTo(690);
        assertThat(s.completed()).isFalse();

        s = policy.apply(s, DURATION, hb(1000, 10), now);
        assertThat(s.watchedDuration()).isEqualTo(700);
        assertThat(s.completed()).isTrue();
    }

    @Test
    void creditIsBoundedByElapsedWallClockTime() {
        ProgressSnapshot before = new ProgressSnapshot(ProgressStatus.IN_PROGRESS, 100, 100, 10, null, T0);

        ProgressSnapshot after = policy.apply(before, DURATION, hb(600, 500), T0.plusSeconds(10));

        // 10s * 2x speed * 1.25 tolerance + 2s slack
        assertThat(after.watchedDuration()).isCloseTo(100 + 27, within(1e-9));
    }

    @Test
    void firstHeartbeatCreditIsCappedAtTheMaximum() {
        ProgressSnapshot s = policy.apply(null, DURATION, hb(500, 500), T0);

        assertThat(s.watchedDuration()).isEqualTo(120);
    }

    @Test
    void creditNeverExceedsTheLessonDuration() {
        ProgressSnapshot before = new ProgressSnapshot(ProgressStatus.IN_PROGRESS, 990, 995, 99.5, null, T0);

        ProgressSnapshot after = policy.apply(before, DURATION, hb(1000, 50), T0.plusSeconds(60));

        assertThat(after.watchedDuration()).isEqualTo(1000);
        assertThat(after.completionPercentage()).isEqualTo(100.0); // completed by now
    }

    @Test
    void negativeDeltaIsIgnored() {
        ProgressSnapshot before = new ProgressSnapshot(ProgressStatus.IN_PROGRESS, 50, 50, 5, null, T0);

        ProgressSnapshot after = policy.apply(before, DURATION, hb(60, -40), T0.plusSeconds(10));

        assertThat(after.watchedDuration()).isEqualTo(50);
    }

    @Test
    void completionIsStickyAndRewatchingKeepsTheOriginalTimestamp() {
        Instant completedAt = T0.plusSeconds(900);
        ProgressSnapshot done = new ProgressSnapshot(ProgressStatus.COMPLETED, 1000, 950, 100, completedAt, completedAt);

        ProgressSnapshot after = policy.apply(done, DURATION, hb(0, 0), completedAt.plusSeconds(3600));

        assertThat(after.status()).isEqualTo(ProgressStatus.COMPLETED);
        assertThat(after.completedAt()).isEqualTo(completedAt);
        assertThat(after.completionPercentage()).isEqualTo(100.0);
        assertThat(after.lastWatchedPosition()).isZero(); // resume position still follows the learner
    }

    @Test
    void resumePositionIsFlooredAndClampedToTheLesson() {
        assertThat(policy.apply(null, 1800, hb(1125.9, 0), T0).lastWatchedPosition()).isEqualTo(1125);
        assertThat(policy.apply(null, 1800, hb(5000, 0), T0).lastWatchedPosition()).isEqualTo(1800);
        assertThat(policy.apply(null, 1800, hb(-3, 0), T0).lastWatchedPosition()).isZero();
        // the 18:45 example from the requirements
        assertThat(policy.apply(null, 1800, hb(18 * 60 + 45, 0), T0).lastWatchedPosition()).isEqualTo(1125);
    }

    @Test
    void endedWithEnoughWatchTimeCompletes() {
        ProgressSnapshot before = new ProgressSnapshot(ProgressStatus.IN_PROGRESS, 850, 800, 80, null, T0);

        ProgressSnapshot after = policy.apply(before, DURATION, new Heartbeat(850, 10, true), T0.plusSeconds(10));

        assertThat(after.completed()).isTrue();
        assertThat(after.lastWatchedPosition()).isEqualTo(DURATION);
    }

    @Test
    void anUnknownDurationNeverCompletes() {
        ProgressSnapshot s = policy.apply(null, 0, new Heartbeat(500, 30, true), T0);

        assertThat(s.status()).isEqualTo(ProgressStatus.IN_PROGRESS);
        assertThat(s.completionPercentage()).isZero();
        assertThat(s.completedAt()).isNull();
    }

    @Test
    void firstHeartbeatAtTheStartIsNotStartedYet() {
        ProgressSnapshot s = policy.apply(null, DURATION, hb(0, 0), T0);

        assertThat(s.status()).isEqualTo(ProgressStatus.NOT_STARTED);
        assertThat(s.lastWatchedAt()).isEqualTo(T0);
    }

    @Test
    void completionPercentageTracksWatchedTime() {
        ProgressSnapshot s = policy.apply(null, DURATION, hb(250, 100), T0);
        s = policy.apply(s, DURATION, hb(400, 100), T0.plusSeconds(100));
        s = policy.apply(s, DURATION, hb(450, 50), T0.plusSeconds(150));

        assertThat(s.completionPercentage()).isCloseTo(25.0, within(1e-9));
    }
}
