# REST API contract

Base path `/api`. JSON everywhere. Every endpoint except `/api/auth/register` and `/api/auth/login`
requires `Authorization: Bearer <jwt>`. All ids are numbers (`Long`). Timestamps are ISO-8601 UTC
strings (`Instant`). Durations and positions are **seconds**.

## Errors

RFC 9457 `application/problem+json` (Spring `ProblemDetail`) with an extra string property `code`:

| HTTP | `code`                | When                                                         |
|------|-----------------------|--------------------------------------------------------------|
| 400  | `VALIDATION_FAILED`   | bad body; extra property `errors: { field: message }`        |
| 401  | `INVALID_CREDENTIALS` | wrong email/password on login                                |
| 401  | `UNAUTHENTICATED`     | missing / invalid / expired token                            |
| 403  | `NOT_ENROLLED`        | course content or progress requested without enrolment       |
| 404  | `NOT_FOUND`           | unknown course / lesson                                      |
| 409  | `CONFLICT`            | progress write lost a race 5 times in a row (client may retry) |
| 409  | `EMAIL_TAKEN`         | register with an existing email                              |

## Auth

### `POST /api/auth/register`
Body `{ "email", "password" (min 8), "displayName" (1..60) }` → `201` `AuthResponse`.

### `POST /api/auth/login`
Body `{ "email", "password" }` → `200` `AuthResponse`.

### `GET /api/auth/me` → `User`

```jsonc
// AuthResponse
{ "token": "<jwt>", "expiresAt": "2026-12-04T10:00:00Z", "user": { "id": 1, "email": "a@b.c", "displayName": "Ada" } }
```

## Catalogue

### `GET /api/courses` → `CourseSummary[]`
```jsonc
{ "id": 1, "title": "...", "description": "...", "thumbnail": "https://...",
  "sectionCount": 3, "lessonCount": 12, "totalDurationSeconds": 5400,
  "enrolled": true, "completedLessons": 4, "progressPercent": 33 }   // progress fields are 0/false when not enrolled
```

### `GET /api/courses/{courseId}` → `CourseDetail` (public outline: **no `youtubeVideoId`**)
```jsonc
{ "id": 1, "title": "...", "description": "...", "thumbnail": "...",
  "enrolled": false, "lessonCount": 12, "totalDurationSeconds": 5400,
  "sections": [ { "id": 10, "title": "...", "displayOrder": 1,
      "lessons": [ { "id": 100, "title": "...", "description": "...", "durationSeconds": 600, "displayOrder": 1 } ] } ] }
```

### `POST /api/courses/{courseId}/enroll` → `200` `CourseSummary` (idempotent; enrolling twice is a no-op)

## Learning

### `GET /api/courses/{courseId}/learn` → `LearningCourse` (enrolled only, else 403 `NOT_ENROLLED`)
```jsonc
{ "id": 1, "title": "...", "description": "...", "thumbnail": "...",
  "completionThreshold": 0.9,
  "progress": { "completedLessons": 4, "totalLessons": 12, "percent": 33, "completed": false },
  "resumeLessonId": 104,
  "sections": [ { "id": 10, "title": "...", "displayOrder": 1, "lessons": [
     { "id": 100, "sectionId": 10, "title": "...", "description": "...",
       "youtubeVideoId": "dQw4w9WgXcQ",
       "durationSeconds": 600, "displayOrder": 1,
       "status": "COMPLETED",                  // NOT_STARTED | IN_PROGRESS | COMPLETED (the UI shows completed / not completed)
       "lastWatchedPosition": 0, "watchedDuration": 590.5, "completionPercentage": 100,
       "completedAt": "2026-11-27T10:00:00Z", "lastWatchedAt": "2026-11-27T10:00:00Z" } ] } ] }
```
* Lessons are ordered by section `displayOrder` then lesson `displayOrder`.
* Every lesson is always open: there is no locking and every lesson carries its `youtubeVideoId`.
* `resumeLessonId`: the lesson with the newest `lastWatchedAt` that is not COMPLETED; else the first
  not-COMPLETED lesson; else (course finished) the lesson with the newest `lastWatchedAt`, else the first lesson.
* Lessons without progress rows are `NOT_STARTED` with zeros and null timestamps.

### `GET /api/lessons/{lessonId}/progress` → `LessonProgress`
Enrolled only (403 `NOT_ENROLLED`). Lets the client refresh the resume position
(for example when another device watched in the meantime). Returns zeros/`NOT_STARTED` when there is no row.

### `POST /api/lessons/{lessonId}/progress` → `ProgressUpdateResponse`
Heartbeat. Called by the player every ~10s while playing, on pause, on seek-settle, on end, and on leaving the page.
```jsonc
// request
{ "position": 1125.4,        // required, >= 0, current playback position
  "watchedDelta": 9.8,       // optional, default 0, >= 0: seconds of video actually played since the previous heartbeat
  "duration": 1800,          // optional: duration reported by the player; only used when the stored lesson duration is 0
  "ended": false }           // optional: true when the player reached the end

// response
{ "progress":       { "lessonId": 100, "status": "IN_PROGRESS", "lastWatchedPosition": 1125, "watchedDuration": 1020.3,
                      "completionPercentage": 56.7, "completedAt": null, "lastWatchedAt": "..." },
  "courseProgress": { "completedLessons": 4, "totalLessons": 12, "percent": 33, "completed": false },
  "newlyCompleted": false,   // true only on the request that flipped the lesson to COMPLETED
  "nextLessonId": null }     // the next lesson in course order once newlyCompleted, else null
```

Server rules (all configurable under `app.progress.*`):
* `lastWatchedPosition = floor(clamp(position, 0, duration))`.
* `watchedDelta` is **credited** as `min(delta, (secondsSinceLastHeartbeat * 2 * 1.25) + 2, 120, duration - watchedDuration)`
  (when there is no previous heartbeat the wall-clock bound is skipped). This is what stops seek-to-end from counting as watching.
* `completionPercentage = min(100, watchedDuration / duration * 100)`.
* A lesson becomes `COMPLETED` (sticky, never regresses, `completedAt` set once) when
  `position >= completion-threshold * duration` (default 0.9) **and** `watchedDuration >= min-watched-ratio * duration`
  (default 0.7). Once completed `completionPercentage` is 100.
* `IN_PROGRESS` as soon as position > 0 or watchedDuration > 0.
* Concurrent writers (two tabs/devices) are handled with optimistic locking + a bounded retry (5 attempts, jittered back-off); unique `(user, lesson)`.
* 403 `NOT_ENROLLED` when the caller isn't enrolled in the lesson's course; no row is written.

## Config (application.properties)

```
app.security.jwt-secret=${JWT_SECRET:<dev default, >= 32 bytes>}
app.security.jwt-ttl=7d
app.cors.allowed-origins=http://localhost:4200
app.progress.completion-threshold=0.9
app.progress.min-watched-ratio=0.7
app.progress.max-playback-rate=2.0         # credit bound: elapsed * rate * tolerance + slack, capped
app.progress.clock-tolerance=1.25
app.progress.slack-seconds=2
app.progress.max-credit-per-heartbeat=120
app.seed.enabled=true
app.seed.demo-user.enabled=true   # demo@example.com / demo1234
```
