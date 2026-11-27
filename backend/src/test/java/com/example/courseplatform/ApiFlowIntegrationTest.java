package com.example.courseplatform;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.courseplatform.course.Course;
import com.example.courseplatform.course.CourseRepository;
import com.example.courseplatform.course.Lesson;
import com.example.courseplatform.course.Section;
import com.jayway.jsonpath.JsonPath;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** End-to-end API behaviour through the real security filter chain and an in-memory H2 database. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ApiFlowIntegrationTest {

    private static final String PASSWORD = "correct-horse-1";

    /** Heartbeat credit depends on wall-clock time between requests, so tests drive the clock by hand. */
    static class MutableClock extends Clock {
        private volatile Instant now = Instant.now();

        void advance(Duration duration) {
            now = now.plus(duration);
        }

        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }

    @TestConfiguration
    static class ClockConfig {
        @Bean
        @Primary
        MutableClock testClock() {
            return new MutableClock();
        }
    }

    @Autowired MockMvc mvc;
    @Autowired CourseRepository courses;
    @Autowired MutableClock clock;

    private long courseId;
    private long lesson1;
    private long lesson2;
    private long lesson3;

    @BeforeEach
    void createCourse() {
        Course course = new Course("Test course " + UUID.randomUUID(), "A course for tests", null);
        Section s1 = course.addSection("Section 1", 1);
        s1.addLesson("Lesson 1", "first", "aaaaaaaaaaa", 100, 1);
        s1.addLesson("Lesson 2", "second", "bbbbbbbbbbb", 100, 2);
        course.addSection("Section 2", 2).addLesson("Lesson 3", "third", "ccccccccccc", 100, 1);
        course = courses.saveAndFlush(course);
        courseId = course.getId();
        java.util.List<Lesson> all = course.getSections().stream().flatMap(s -> s.getLessons().stream()).toList();
        lesson1 = all.get(0).getId();
        lesson2 = all.get(1).getId();
        lesson3 = all.get(2).getId();
    }

    // ---------------------------------------------------------------- auth

    @Test
    void registerLoginAndMe() throws Exception {
        String email = unique("ada");

        ResultActions registered = register(email, "Ada").andExpect(status().isCreated())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.expiresAt").isNotEmpty())
                .andExpect(jsonPath("$.user.email").value(email))
                .andExpect(jsonPath("$.user.displayName").value("Ada"));
        String token = tokenOf(registered);

        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.email").value(email));

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json("email", email.toUpperCase(), "password", PASSWORD)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void duplicateEmailWrongPasswordAndInvalidBodiesAreRejected() throws Exception {
        String email = unique("dup");
        register(email, "First").andExpect(status().isCreated());

        register(email, "Second").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EMAIL_TAKEN"));

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json("email", email, "password", "wrong-password")))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json("email", "nobody@example.com", "password", PASSWORD)))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));

        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json("email", "not-an-email", "password", "short", "displayName", "")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.errors.email").exists())
                .andExpect(jsonPath("$.errors.password").exists())
                .andExpect(jsonPath("$.errors.displayName").exists());
    }

    @Test
    void unauthenticatedRequestsGet401() throws Exception {
        mvc.perform(get("/api/courses")).andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        mvc.perform(get("/api/courses/" + courseId + "/learn")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/lessons/" + lesson1 + "/progress").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"position\":1}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/courses").header("Authorization", "Bearer not.a.jwt"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    // ---------------------------------------------------------- authorisation

    @Test
    void contentAndProgressRequireEnrolment() throws Exception {
        String token = newUser("outsider");

        // the public outline is visible but never exposes video ids
        mvc.perform(get("/api/courses/" + courseId).header("Authorization", bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enrolled").value(false))
                .andExpect(jsonPath("$.lessonCount").value(3))
                .andExpect(jsonPath("$.totalDurationSeconds").value(300))
                .andExpect(jsonPath("$.sections", hasSize(2)))
                .andExpect(jsonPath("$.sections[0].lessons[0].youtubeVideoId").doesNotExist());

        mvc.perform(get("/api/courses/" + courseId + "/learn").header("Authorization", bearer(token)))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_ENROLLED"));
        mvc.perform(get("/api/lessons/" + lesson1 + "/progress").header("Authorization", bearer(token)))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_ENROLLED"));
        heartbeat(token, lesson1, 10, 10, false)
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_ENROLLED"));

        mvc.perform(get("/api/courses/999999/learn").header("Authorization", bearer(token)))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND"));
        mvc.perform(get("/api/courses/not-a-number").header("Authorization", bearer(token)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void enrollingIsIdempotentAndShowsUpInTheCatalogue() throws Exception {
        String token = newUser("learner");

        for (int i = 0; i < 2; i++) {
            mvc.perform(post("/api/courses/" + courseId + "/enroll").header("Authorization", bearer(token)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(courseId))
                    .andExpect(jsonPath("$.enrolled").value(true))
                    .andExpect(jsonPath("$.lessonCount").value(3))
                    .andExpect(jsonPath("$.sectionCount").value(2))
                    .andExpect(jsonPath("$.totalDurationSeconds").value(300))
                    .andExpect(jsonPath("$.progressPercent").value(0));
        }
        mvc.perform(get("/api/courses").header("Authorization", bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id==" + courseId + ")].enrolled").value(true));
    }

    @Test
    void everyLessonIsOpenFromTheStart() throws Exception {
        String token = enrolledUser("open");

        mvc.perform(get("/api/courses/" + courseId + "/learn").header("Authorization", bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completionThreshold").value(0.9))
                .andExpect(jsonPath("$.progress.completedLessons").value(0))
                .andExpect(jsonPath("$.progress.totalLessons").value(3))
                .andExpect(jsonPath("$.resumeLessonId").value(lesson1))
                .andExpect(jsonPath("$.sections[0].lessons[0].youtubeVideoId").value("aaaaaaaaaaa"))
                .andExpect(jsonPath("$.sections[0].lessons[0].status").value("NOT_STARTED"))
                .andExpect(jsonPath("$.sections[0].lessons[1].youtubeVideoId").value("bbbbbbbbbbb"))
                .andExpect(jsonPath("$.sections[1].lessons[0].youtubeVideoId").isNotEmpty())
                .andExpect(jsonPath("$.sections[0].lessons[1].locked").doesNotExist());

        // a learner may jump straight to any lesson and track progress there
        mvc.perform(get("/api/lessons/" + lesson3 + "/progress").header("Authorization", bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("NOT_STARTED"));
        clock.advance(Duration.ofSeconds(10));
        heartbeat(token, lesson3, 50, 10, false)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.progress.status").value("IN_PROGRESS"));
        mvc.perform(get("/api/courses/" + courseId + "/learn").header("Authorization", bearer(token)))
                .andExpect(jsonPath("$.resumeLessonId").value(lesson3));
    }

    // ------------------------------------------------------------ progress

    @Test
    void watchingALessonSavesResumeProgressAndFinishingItMarksItCompleted() throws Exception {
        String token = enrolledUser("watcher");

        // watch 40s in 10s heartbeats
        for (int second = 10; second <= 40; second += 10) {
            clock.advance(Duration.ofSeconds(10));
            heartbeat(token, lesson1, second, 10, false)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.progress.status").value("IN_PROGRESS"))
                    .andExpect(jsonPath("$.progress.lastWatchedPosition").value(second))
                    .andExpect(jsonPath("$.newlyCompleted").value(false))
                    .andExpect(jsonPath("$.nextLessonId").value(nullValue()));
        }

        // a later "page load" (new request, same token) resumes exactly where we stopped
        mvc.perform(get("/api/lessons/" + lesson1 + "/progress").header("Authorization", bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lessonId").value(lesson1))
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.lastWatchedPosition").value(40))
                .andExpect(jsonPath("$.watchedDuration").value(40.0))
                .andExpect(jsonPath("$.completionPercentage").value(40.0));
        mvc.perform(get("/api/courses/" + courseId + "/learn").header("Authorization", bearer(token)))
                .andExpect(jsonPath("$.resumeLessonId").value(lesson1))
                .andExpect(jsonPath("$.sections[0].lessons[0].lastWatchedPosition").value(40))
                .andExpect(jsonPath("$.sections[0].lessons[0].status").value("IN_PROGRESS"));

        // keep watching to the end; completion fires once the 90% / 70% rules are both met
        boolean completedSeen = false;
        for (int second = 50; second <= 100; second += 10) {
            clock.advance(Duration.ofSeconds(10));
            ResultActions result = heartbeat(token, lesson1, second, 10, second == 100).andExpect(status().isOk());
            String body = result.andReturn().getResponse().getContentAsString();
            boolean newly = JsonPath.read(body, "$.newlyCompleted");
            if (newly) {
                completedSeen = true;
                result.andExpect(jsonPath("$.progress.status").value("COMPLETED"))
                        .andExpect(jsonPath("$.progress.completionPercentage").value(100.0))
                        .andExpect(jsonPath("$.progress.completedAt").isNotEmpty())
                        .andExpect(jsonPath("$.nextLessonId").value(lesson2))
                        .andExpect(jsonPath("$.courseProgress.completedLessons").value(1))
                        .andExpect(jsonPath("$.courseProgress.percent").value(33));
                break;
            }
        }
        org.junit.jupiter.api.Assertions.assertTrue(completedSeen, "lesson 1 should have completed");

        // course progress counts it, and the learner resumes at the next unfinished lesson
        mvc.perform(get("/api/courses/" + courseId + "/learn").header("Authorization", bearer(token)))
                .andExpect(jsonPath("$.progress.percent").value(33))
                .andExpect(jsonPath("$.resumeLessonId").value(lesson2))
                .andExpect(jsonPath("$.sections[0].lessons[0].status").value("COMPLETED"));
        heartbeat(token, lesson2, 10, 10, false).andExpect(status().isOk());

        // re-watching the completed lesson never un-completes it nor re-fires newlyCompleted
        clock.advance(Duration.ofSeconds(10));
        heartbeat(token, lesson1, 3, 3, false)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.progress.status").value("COMPLETED"))
                .andExpect(jsonPath("$.progress.lastWatchedPosition").value(3))
                .andExpect(jsonPath("$.newlyCompleted").value(false));
    }

    @Test
    void seekingToTheEndDoesNotCompleteALesson() throws Exception {
        String token = enrolledUser("skipper");

        clock.advance(Duration.ofSeconds(5));
        heartbeat(token, lesson1, 100, 0, true)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.progress.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.progress.lastWatchedPosition").value(100))
                .andExpect(jsonPath("$.progress.watchedDuration").value(0.0))
                .andExpect(jsonPath("$.newlyCompleted").value(false));

        // claiming a huge watched delta in a 1-second window is clamped by the wall-clock bound
        clock.advance(Duration.ofSeconds(1));
        heartbeat(token, lesson1, 100, 100, true)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.progress.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.newlyCompleted").value(false));

        mvc.perform(get("/api/courses/" + courseId + "/learn").header("Authorization", bearer(token)))
                .andExpect(jsonPath("$.progress.completedLessons").value(0));
    }

    @Test
    void progressIsPrivatePerUser() throws Exception {
        String alice = enrolledUser("alice");
        String bob = enrolledUser("bob");

        clock.advance(Duration.ofSeconds(10));
        heartbeat(alice, lesson1, 60, 10, false).andExpect(status().isOk());

        mvc.perform(get("/api/lessons/" + lesson1 + "/progress").header("Authorization", bearer(alice)))
                .andExpect(jsonPath("$.lastWatchedPosition").value(60));
        mvc.perform(get("/api/lessons/" + lesson1 + "/progress").header("Authorization", bearer(bob)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("NOT_STARTED"))
                .andExpect(jsonPath("$.lastWatchedPosition").value(0))
                .andExpect(jsonPath("$.lastWatchedAt").value(nullValue()));
        mvc.perform(get("/api/courses/" + courseId + "/learn").header("Authorization", bearer(bob)))
                .andExpect(jsonPath("$.sections[0].lessons[0].status").value("NOT_STARTED"))
                .andExpect(jsonPath("$.sections[0].lessons[0].lastWatchedPosition").value(0));

        // an enrolled-nowhere third user cannot read it either
        mvc.perform(get("/api/lessons/" + lesson1 + "/progress").header("Authorization", bearer(newUser("mallory"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void invalidHeartbeatsAreRejected() throws Exception {
        String token = enrolledUser("badbeat");

        mvc.perform(post("/api/lessons/" + lesson1 + "/progress").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"position\":-5}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.errors.position").exists());
        mvc.perform(post("/api/lessons/" + lesson1 + "/progress").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"watchedDelta\":5}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors.position").exists());
        mvc.perform(post("/api/lessons/" + lesson1 + "/progress").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content("not json"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/lessons/424242/progress").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"position\":1}"))
                .andExpect(status().isNotFound());
    }

    // ------------------------------------------------------------- helpers

    private String enrolledUser(String prefix) throws Exception {
        String token = newUser(prefix);
        mvc.perform(post("/api/courses/" + courseId + "/enroll").header("Authorization", bearer(token)))
                .andExpect(status().isOk());
        return token;
    }

    private String newUser(String prefix) throws Exception {
        return tokenOf(register(unique(prefix), prefix).andExpect(status().isCreated()));
    }

    private ResultActions register(String email, String name) throws Exception {
        return mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json("email", email, "password", PASSWORD, "displayName", name)));
    }

    private ResultActions heartbeat(String token, long lessonId, double position, double delta, boolean ended)
            throws Exception {
        return mvc.perform(post("/api/lessons/" + lessonId + "/progress").header("Authorization", bearer(token))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"position\":" + position + ",\"watchedDelta\":" + delta + ",\"ended\":" + ended + "}"));
    }

    private static String tokenOf(ResultActions registered) throws Exception {
        return JsonPath.read(registered.andReturn().getResponse().getContentAsString(), "$.token");
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }

    private static String unique(String prefix) {
        return prefix + "-" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
    }

    private static String json(String... keyValues) {
        StringBuilder sb = new StringBuilder("{");
        for (int i = 0; i < keyValues.length; i += 2) {
            if (i > 0) sb.append(',');
            sb.append('"').append(keyValues[i]).append("\":\"").append(keyValues[i + 1]).append('"');
        }
        return sb.append('}').toString();
    }
}
