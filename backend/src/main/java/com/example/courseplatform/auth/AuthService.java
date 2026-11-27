package com.example.courseplatform.auth;

import com.example.courseplatform.auth.AuthDtos.AuthResponse;
import com.example.courseplatform.auth.AuthDtos.LoginRequest;
import com.example.courseplatform.auth.AuthDtos.RegisterRequest;
import com.example.courseplatform.auth.AuthDtos.UserDto;
import com.example.courseplatform.common.error.ApiException;
import com.example.courseplatform.user.User;
import com.example.courseplatform.user.UserRepository;
import java.util.Locale;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final TokenService tokens;
    /** Compared against when the email is unknown so login timing does not reveal which emails exist. */
    private final String dummyHash;

    public AuthService(UserRepository users, PasswordEncoder passwordEncoder, TokenService tokens) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.tokens = tokens;
        this.dummyHash = passwordEncoder.encode("not-a-real-password");
    }

    public AuthResponse register(RegisterRequest request) {
        String email = normalize(request.email());
        if (users.existsByEmail(email)) {
            throw ApiException.emailTaken();
        }
        User user;
        try {
            user = users.saveAndFlush(new User(email, request.displayName().trim(),
                    passwordEncoder.encode(request.password())));
        } catch (DataIntegrityViolationException raceOnEmail) {
            throw ApiException.emailTaken();
        }
        return respond(user);
    }

    public AuthResponse login(LoginRequest request) {
        User user = users.findByEmail(normalize(request.email())).orElse(null);
        String hash = user == null ? dummyHash : user.getPasswordHash();
        boolean matches = passwordEncoder.matches(request.password(), hash);
        if (user == null || !matches) {
            throw ApiException.invalidCredentials();
        }
        return respond(user);
    }

    public UserDto me(long userId) {
        return users.findById(userId).map(AuthService::toDto).orElseThrow(ApiException::unauthenticated);
    }

    private AuthResponse respond(User user) {
        TokenService.IssuedToken token = tokens.issue(user);
        return new AuthResponse(token.value(), token.expiresAt(), toDto(user));
    }

    private static UserDto toDto(User user) {
        return new UserDto(user.getId(), user.getEmail(), user.getDisplayName());
    }

    private static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
