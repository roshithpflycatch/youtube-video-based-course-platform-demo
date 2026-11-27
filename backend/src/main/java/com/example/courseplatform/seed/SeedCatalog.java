package com.example.courseplatform.seed;

import java.util.List;

/**
 * Demo content. Every video was checked against YouTube's oEmbed endpoint (public + embeddable) and the durations
 * are the videos' real lengths. Only ids are stored - the app never hosts or downloads any media.
 */
final class SeedCatalog {

    private SeedCatalog() {}

    record LessonSeed(String title, String description, String youtubeVideoId, int durationSeconds) {}

    record SectionSeed(String title, List<LessonSeed> lessons) {}

    record CourseSeed(String title, String description, String thumbnail, List<SectionSeed> sections) {}

    private static String thumb(String videoId) {
        return "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg";
    }

    static List<CourseSeed> courses() {
        return List.of(angular(), javascriptAndTypeScript(), springBoot());
    }

    private static CourseSeed angular() {
        return new CourseSeed(
                "Angular Essentials",
                "Learn modern Angular straight from the Angular team: components, signals, services, routing, forms"
                        + " and HTTP. Nine short lessons that take you from an empty folder to a working application.",
                thumb("xAT0lHYhHMY"),
                List.of(
                        new SectionSeed("Getting Started with Angular", List.of(
                                new LessonSeed("Welcome to Angular",
                                        "A four-minute tour of what Angular is, what it is good at and what you will "
                                                + "build in this course.", "xAT0lHYhHMY", 255),
                                new LessonSeed("Setting Up Your First Project",
                                        "Install the Angular CLI, scaffold a new application and run it locally.",
                                        "UnOwDuliqZA", 396),
                                new LessonSeed("Building with Components",
                                        "Create components, bind data into templates and compose them into a small "
                                                + "user interface.", "R0nRX8jD2D0", 558))),
                        new SectionSeed("Building Blocks", List.of(
                                new LessonSeed("Customising Components and Directives",
                                        "Pass data with inputs and outputs, then style and extend elements with "
                                                + "directives.", "eM3zi_n7lNs", 738),
                                new LessonSeed("Reactive State with Signals",
                                        "Model state with signal, computed and effect, and see why signals make "
                                                + "change detection simpler.", "EEzDLpIbW9w", 662),
                                new LessonSeed("Sharing Logic with Services",
                                        "Move logic out of components into injectable services and wire them up with "
                                                + "dependency injection.", "-jRxG84AzCI", 845))),
                        new SectionSeed("Routing, Forms and Data", List.of(
                                new LessonSeed("Navigating with the Router",
                                        "Define routes, link between pages and read route parameters to build "
                                                + "multi-page apps.", "r5DEBMuStPw", 951),
                                new LessonSeed("Collecting Input with Forms",
                                        "Build forms with validation and clear feedback for the people filling them "
                                                + "in.", "kWbk-dOJaNQ", 582),
                                new LessonSeed("Fetching Data with HttpClient",
                                        "Call a REST API with HttpClient, handle the response and display the "
                                                + "results.", "5K10oYJ5Y-E", 762)))));
    }

    private static CourseSeed javascriptAndTypeScript() {
        return new CourseSeed(
                "Modern JavaScript & TypeScript",
                "Get fluent in today's JavaScript - ES6 features and asynchronous code - then add static types with "
                        + "TypeScript, from the basics through narrowing, generics and utility types.",
                thumb("DHjqpvDnNGE"),
                List.of(
                        new SectionSeed("JavaScript Foundations", List.of(
                                new LessonSeed("JavaScript at a Glance",
                                        "A fast overview of the language that runs the web and where it came from.",
                                        "DHjqpvDnNGE", 156),
                                new LessonSeed("Modern JavaScript with ES6",
                                        "Arrow functions, destructuring, modules, classes and the other ES6 features "
                                                + "you will use every day.", "NCwa_xi0Uuc", 3005),
                                new LessonSeed("Asynchronous JavaScript",
                                        "Callbacks, promises and async/await: how to write code that waits without "
                                                + "freezing the page.", "PoRJizFvM7s", 1470))),
                        new SectionSeed("TypeScript Essentials", List.of(
                                new LessonSeed("TypeScript at a Glance",
                                        "Why a typed superset of JavaScript is worth it, in under three minutes.",
                                        "zQnBQ4tB3ZA", 145),
                                new LessonSeed("TypeScript: The Basics",
                                        "Primitive types, interfaces, functions and the compiler options that matter.",
                                        "ahCwqrYpIuM", 721),
                                new LessonSeed("TypeScript in Depth",
                                        "A full hour-long tutorial covering types, classes, generics and modules with"
                                                + " worked examples.", "d56mG7DezGs", 3868))),
                        new SectionSeed("Advanced Types", List.of(
                                new LessonSeed("Type Narrowing",
                                        "Use type guards and control-flow analysis to make union types safe to work "
                                                + "with.", "WAlJfSFngxw", 711),
                                new LessonSeed("Generics",
                                        "Write reusable, type-safe functions and types with generic parameters and "
                                                + "constraints.", "EcCTIExsqmI", 771),
                                new LessonSeed("Utility Types",
                                        "Partial, Pick, Omit, Record and friends: transform types instead of "
                                                + "rewriting them.", "BhNSauna0eo", 1329)))));
    }

    private static CourseSeed springBoot() {
        return new CourseSeed(
                "Spring Boot & Java Backend Development",
                "Build production-style Java back ends with Spring Boot 4: REST APIs, validation, error handling, "
                        + "persistence with Spring Data JPA and automated testing.",
                thumb("l9AzO1FMgM8"),
                List.of(
                        new SectionSeed("Java and Spring Boot Foundations", List.of(
                                new LessonSeed("Java at a Glance",
                                        "What Java is, where it runs and why it is still everywhere.",
                                        "l9AzO1FMgM8", 145),
                                new LessonSeed("Spring Boot in 30 Minutes",
                                        "Create a project, understand auto-configuration and ship a first working "
                                                + "endpoint.", "59twysAveKI", 1690),
                                new LessonSeed("What's New in Spring Boot 4",
                                        "A conference tour of Spring Boot 4 and Spring Framework 7 and what changes "
                                                + "for you.", "6zfuCPQzrwE", 2552))),
                        new SectionSeed("Building REST APIs", List.of(
                                new LessonSeed("Your First Spring Boot 4 REST API",
                                        "Build a REST API with controllers, records and the latest Spring Boot 4 "
                                                + "conventions.", "klnxzL8oQdM", 1532),
                                new LessonSeed("Validation and Exception Handling",
                                        "Validate request bodies and turn exceptions into clean, consistent error "
                                                + "responses.", "gPnd-hzM_6A", 2286),
                                new LessonSeed("Spring Boot Project Walkthrough",
                                        "An extended hands-on tutorial that ties controllers, services and "
                                                + "configuration together.", "gJrjgg1KVL4", 4281))),
                        new SectionSeed("Persistence and Testing", List.of(
                                new LessonSeed("Spring Data JPA Basics",
                                        "Entities, repositories and derived queries in eleven minutes.",
                                        "GkkcZXF-mD8", 660),
                                new LessonSeed("Spring Data JPA in Practice",
                                        "Relationships, queries and persistence patterns on a realistic example "
                                                + "(2021 recording; the concepts still apply).", "8SGI_XS5OPw", 3722),
                                new LessonSeed("Testing with JUnit 5 and Mockito",
                                        "Write fast unit tests for services and controllers with JUnit 5 and "
                                                + "Mockito.", "XVFqOFKGeGM", 1837)))));
    }
}
