package com.example.courseplatform.common.error;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;

public final class Problems {

    private Problems() {}

    public static ProblemDetail of(HttpStatus status, String code, String detail) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(status.getReasonPhrase());
        problem.setProperty("code", code);
        return problem;
    }

    /** Minimal JSON for filter-level errors (entry point / access denied) written outside MVC. */
    public static String json(HttpStatus status, String code, String detail) {
        return "{\"type\":\"about:blank\",\"title\":\"" + status.getReasonPhrase() + "\",\"status\":"
                + status.value() + ",\"detail\":\"" + detail + "\",\"code\":\"" + code + "\"}";
    }
}
