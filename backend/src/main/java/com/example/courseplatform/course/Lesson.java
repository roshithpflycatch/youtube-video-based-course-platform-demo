package com.example.courseplatform.course;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "lessons")
public class Lesson {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "section_id", nullable = false)
    private Section section;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false, length = 2000)
    private String description;

    /** Only the YouTube video id is stored; no media is ever stored locally. */
    @Column(name = "youtube_video_id", nullable = false, length = 20)
    private String youtubeVideoId;

    @Column(name = "duration_seconds", nullable = false)
    private int durationSeconds;

    @Column(name = "display_order", nullable = false)
    private int displayOrder;

    protected Lesson() {}

    Lesson(Section section, String title, String description, String youtubeVideoId, int durationSeconds,
            int displayOrder) {
        this.section = section;
        this.title = title;
        this.description = description;
        this.youtubeVideoId = youtubeVideoId;
        this.durationSeconds = durationSeconds;
        this.displayOrder = displayOrder;
    }

    public Long getId() { return id; }
    public Section getSection() { return section; }
    public String getTitle() { return title; }
    public String getDescription() { return description; }
    public String getYoutubeVideoId() { return youtubeVideoId; }
    public int getDurationSeconds() { return durationSeconds; }
    public int getDisplayOrder() { return displayOrder; }

    public void setDurationSeconds(int durationSeconds) { this.durationSeconds = durationSeconds; }
}
