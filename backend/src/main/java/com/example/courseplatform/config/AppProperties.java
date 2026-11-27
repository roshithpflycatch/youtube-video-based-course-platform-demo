package com.example.courseplatform.config;

import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** Typed view of every {@code app.*} property (defaults here mirror application.properties). */
@ConfigurationProperties(prefix = "app")
public record AppProperties(
        @DefaultValue Security security,
        @DefaultValue Cors cors,
        @DefaultValue Progress progress,
        @DefaultValue Seed seed) {

    public static final String DEV_JWT_SECRET = "dev-only-secret-change-me-dev-only-secret-change-me";

    public record Security(
            @DefaultValue(DEV_JWT_SECRET) String jwtSecret,
            @DefaultValue("7d") Duration jwtTtl,
            @DefaultValue("courseplatform") String issuer) {}

    public record Cors(@DefaultValue("http://localhost:4200") List<String> allowedOrigins) {}

    public record Progress(
            @DefaultValue("0.9") double completionThreshold,
            @DefaultValue("0.7") double minWatchedRatio,
            @DefaultValue("2.0") double maxPlaybackRate,
            @DefaultValue("1.25") double clockTolerance,
            @DefaultValue("2") double slackSeconds,
            @DefaultValue("120") double maxCreditPerHeartbeat) {}

    public record Seed(@DefaultValue("true") boolean enabled, @DefaultValue DemoUser demoUser) {}

    public record DemoUser(
            @DefaultValue("true") boolean enabled,
            @DefaultValue("demo@example.com") String email,
            @DefaultValue("demo1234") String password,
            @DefaultValue("Demo Learner") String displayName) {}
}
