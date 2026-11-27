# Ascend – YouTube-based video course platform

A learning platform in the spirit of Udemy / Coursera where the videos are **YouTube links**, but the
experience is a branded course player: enrol, watch any lesson, change speed, seek, leave at any
point and **resume exactly where you stopped – on any device**.

| | |
|---|---|
| **Frontend** | Angular 22 (standalone components, signals, zoneless), Angular Router, RxJS, `@angular/youtube-player` |
| **Backend**  | Java 21+ / Spring Boot 4, Spring Security (stateless JWT), Spring Data JPA, REST |
| **Database** | H2 file database by default (persistent across restarts); PostgreSQL via the `postgres` profile |

```
backend/    Spring Boot API            (./mvnw spring-boot:run)
frontend/   Angular app                (npm start)
docs/API.md REST contract shared by both sides
```

## Run it

Prerequisites: JDK 21+ and Node 22+ (Maven and the Angular CLI are fetched through the wrapper / npm).

```bash
# 1. API on http://localhost:8081  (seeds demo courses + a demo user on first start)
cd backend && ./mvnw spring-boot:run

# 2. UI on http://localhost:4200   (proxies /api to :8081)
cd frontend && npm install && npm start
```

The API listens on **8081** (not 8080, which is often taken by a local nginx/Docker stack). Change it with
`SERVER_PORT=…` and tell the dev proxy with `API_URL=http://localhost:… npm start`.

Open <http://localhost:4200> and click **Use the demo account** (`demo@example.com` / `demo1234`), or register.
Pick a course → **Enrol** → start watching.

Tests: `cd backend && ./mvnw test` (30 tests) · `cd frontend && npm test` (40 tests)

### Seeded content

Three courses (27 lessons) built from real, public YouTube videos – each id was checked against YouTube's
oEmbed endpoint and its real duration read from the watch page.

| Course | Lessons | Total |
|---|---|---|
| Angular Essentials (the Angular team's "Learning Angular" series) | 9 | 1 h 36 min |
| Modern JavaScript & TypeScript | 9 | 3 h 23 min |
| Spring Boot & Java Backend Development | 9 | 5 h 12 min |

The Angular lessons are short (4–16 min), which makes the completion flow quick to try; the
TypeScript/Spring lessons run up to ~70 min if you want to test resume on a long video.

## What you get

**Course learning interface** – sidebar with course title, overall progress, expandable sections (state is
remembered), per-lesson status icons (✓ completed / ○ not completed, with the lesson you are on highlighted)
and durations; main area with the player, title, description and Previous / **Next lesson** buttons. A
completion banner appears when every lesson is done. Responsive: two columns on desktop, stacked on
tablet/phone, compact player controls on small screens.

**Custom player** (`frontend/src/app/player/`) – built on `@angular/youtube-player` with YouTube's own
controls turned off: play/pause, ±10 s skip, custom progress bar (buffered fill, hover time, drag-to-seek),
volume + mute, speed menu (0.5× – 2×), fullscreen, current/total time, loading state, friendly errors for
unavailable / private / embedding-disabled videos (with a retry where one can help), and keyboard
shortcuts (`Space/K`, `←/→`, `J/L`, `↑/↓`, `M`, `F`, `< >`, `0–9`, `?`). Colours come from the app's
`--c-primary` token, so re-theming the app re-themes the player.

**Persistent progress** – position is saved every 10 s while playing and on pause, seek-settle, end,
lesson change and page hide (`fetch keepalive`). Opening a lesson asks the server for the freshest position
and resumes from it (18:45 → 18:45). Progress is per user and per lesson, stored server-side, so it follows
you across browsers and devices.

**Completion tracking** – a lesson is simply *completed* or *not completed* in the UI, with a completion
timestamp stored when it completes; the course percentage is derived from completed lessons. Every lesson
can be opened at any time – nothing is locked. (The API still carries `NOT_STARTED` / `IN_PROGRESS` /
`COMPLETED` because the server needs them for resume; the UI shows only completed or not.) After a lesson ends the next one is
loaded after a short, cancellable countdown; it only **autoplays** if the learner chose that ("When a
lesson ends" setting, default: load paused).

## Design decisions worth knowing

### Respecting YouTube
* Playback uses the official IFrame Player API through `@angular/youtube-player`. No video is downloaded or
  stored; only the YouTube video id is kept.
* No persistent UI is ever drawn over the video. Custom controls live in a bar *below* it, so YouTube's own
  title / logo / error UI stays visible and unmodified (only the speed and shortcut popovers open
  over the video, and only while they are open). Fullscreen fullscreens our container – video *and*
  controls – rather than the bare iframe.
* **Our** UI shows no YouTube wording or links. The video frame itself still shows what YouTube renders
  inside it (the title bar when a video starts or pauses, the logo, share button, end-screen suggestions).
  The IFrame API has no switch to remove these, and covering or cropping them would break YouTube's
  embedding rules, so the app doesn't. If you need a completely unbranded player, the video has to come
  from a source you host (e.g. HLS/MP4) instead of YouTube.
* `controls=0`, `disablekb=1`, `fs=0`, `rel=0`, `iv_load_policy=3` are standard, documented player
  parameters. Nothing tries to hide ads, branding or end-screens, or bypass restrictions.
* Autoplay only happens after a user gesture-driven flow and an explicit learner preference.

### Progress & completion rules (server-authoritative)
A lesson completes when the learner **reached the threshold** (`position ≥ 90 %` of the duration) **and**
actually **played** a meaningful share of it (`watchedDuration ≥ 70 %`). So dragging the bar to the end
never completes a lesson.
* The client counts *watched* seconds only when the media clock advances in step with real time × speed
  (seeks/jumps are excluded) and sends that as `watchedDelta`.
* The server doesn't trust it blindly: each heartbeat's credit is capped by the wall-clock time since the
  previous heartbeat (× max speed × tolerance), by a per-request ceiling and by the remaining duration.
* Completion is sticky (never regresses on rewatch) and `completedAt` is written once.
* All thresholds are configuration (`app.progress.*`).

### Efficient, resilient saving
* One heartbeat per ~10 s of playback, not per tick; nothing is sent when nothing changed.
* **Single flight:** never two progress requests at once; changes made while one is in flight are coalesced
  into exactly one follow-up.
* Failed saves keep the unsent watch time, retry with exponential back-off (and immediately on the browser's
  `online` event), and are parked in a per-user localStorage outbox so they survive a refresh; the outbox is
  delivered before the course loads next time. 4xx answers (403/404) are treated as final.
* Two tabs/devices writing the same lesson are handled with optimistic locking + bounded retry.

### Authorisation
* JWT bearer auth; the user id always comes from the token, never from the request.
* Course content and progress need **enrolment** (`403 NOT_ENROLLED`). The public outline contains no video ids.

## Configuration (backend)

| Property | Default | |
|---|---|---|
| `app.security.jwt-secret` (`JWT_SECRET`) | dev value | **Set a long random secret in production** |
| `app.security.jwt-ttl` | `7d` | |
| `app.cors.allowed-origins` | `http://localhost:4200` | not needed behind a same-origin proxy |
| `app.progress.completion-threshold` / `min-watched-ratio` | `0.9` / `0.7` | see above |
| `app.seed.enabled` / `app.seed.demo-user.enabled` | `true` / `true` | turn both off in production |

PostgreSQL: `SPRING_PROFILES_ACTIVE=postgres DB_URL=jdbc:postgresql://host/db DB_USER=… DB_PASSWORD=… ./mvnw spring-boot:run`.

## Known limitations / next steps
* Schema is managed with `ddl-auto=update` – add Flyway/Liquibase migrations before a real deployment.
* No refresh tokens or password reset; the JWT simply lives for `jwt-ttl`.
* Watch-time is client-reported (bounded by the server rules above). A determined user can still fake
  real-time playback; this is a learning aid, not a proctoring system.
* Lesson durations are stored on the server (seeded from YouTube). If one is `0` the server adopts the
  first duration the player reports.
* Learner preferences (speed, volume, auto-advance) are per device (localStorage).
* There is no admin UI – courses come from the seed catalogue (`backend/.../seed/SeedCatalog.java`).
