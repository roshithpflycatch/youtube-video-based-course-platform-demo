package com.example.courseplatform.course;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "sections")
public class Section {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "course_id", nullable = false)
    private Course course;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(name = "display_order", nullable = false)
    private int displayOrder;

    @OneToMany(mappedBy = "section", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("displayOrder ASC")
    private List<Lesson> lessons = new ArrayList<>();

    protected Section() {}

    Section(Course course, String title, int displayOrder) {
        this.course = course;
        this.title = title;
        this.displayOrder = displayOrder;
    }

    public Lesson addLesson(String lessonTitle, String description, String youtubeVideoId, int durationSeconds,
            int lessonOrder) {
        Lesson lesson = new Lesson(this, lessonTitle, description, youtubeVideoId, durationSeconds, lessonOrder);
        lessons.add(lesson);
        return lesson;
    }

    public Long getId() { return id; }
    public Course getCourse() { return course; }
    public String getTitle() { return title; }
    public int getDisplayOrder() { return displayOrder; }
    public List<Lesson> getLessons() { return lessons; }
}
