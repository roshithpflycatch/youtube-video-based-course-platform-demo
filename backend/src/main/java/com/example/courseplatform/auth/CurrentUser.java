package com.example.courseplatform.auth;

import org.springframework.security.oauth2.jwt.Jwt;

/** Resolves the caller's user id from the verified JWT. Never take a user id from a request body or path. */
public final class CurrentUser {

    private CurrentUser() {}

    public static long id(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }
}
