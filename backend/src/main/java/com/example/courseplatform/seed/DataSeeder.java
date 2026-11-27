package com.example.courseplatform.seed;

import com.example.courseplatform.config.AppProperties;
import com.example.courseplatform.course.Course;
import com.example.courseplatform.course.CourseRepository;
import com.example.courseplatform.course.Section;
import com.example.courseplatform.user.User;
import com.example.courseplatform.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Seeds the demo catalogue (and an optional demo account) into an empty database. */
@Component
public class DataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final CourseRepository courses;
    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final AppProperties properties;

    public DataSeeder(CourseRepository courses, UserRepository users, PasswordEncoder passwordEncoder,
            AppProperties properties) {
        this.courses = courses;
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.properties = properties;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!properties.seed().enabled()) {
            return;
        }
        if (courses.count() == 0) {
            for (SeedCatalog.CourseSeed seed : SeedCatalog.courses()) {
                courses.save(build(seed));
            }
            log.info("Seeded {} demo courses", SeedCatalog.courses().size());
        }
        AppProperties.DemoUser demo = properties.seed().demoUser();
        if (demo.enabled() && !users.existsByEmail(demo.email())) {
            users.save(new User(demo.email(), demo.displayName(), passwordEncoder.encode(demo.password())));
            log.info("Seeded demo user {}", demo.email());
        }
    }

    private static Course build(SeedCatalog.CourseSeed seed) {
        Course course = new Course(seed.title(), seed.description(), seed.thumbnail());
        int sectionOrder = 1;
        for (SeedCatalog.SectionSeed sectionSeed : seed.sections()) {
            Section section = course.addSection(sectionSeed.title(), sectionOrder++);
            int lessonOrder = 1;
            for (SeedCatalog.LessonSeed l : sectionSeed.lessons()) {
                section.addLesson(l.title(), l.description(), l.youtubeVideoId(), l.durationSeconds(), lessonOrder++);
            }
        }
        return course;
    }
}
