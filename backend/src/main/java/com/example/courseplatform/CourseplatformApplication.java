package com.example.courseplatform;

import com.example.courseplatform.config.AppProperties;
import java.time.Clock;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
@EnableConfigurationProperties(AppProperties.class)
public class CourseplatformApplication {

	public static void main(String[] args) {
		SpringApplication.run(CourseplatformApplication.class, args);
	}

	/** Injectable clock so time-dependent rules (heartbeat credit bounds) are testable. */
	@Bean
	Clock clock() {
		return Clock.systemUTC();
	}
}
