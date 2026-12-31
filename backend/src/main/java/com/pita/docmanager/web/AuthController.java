package com.pita.docmanager.web;

import com.pita.docmanager.config.SessionFilter;
import com.pita.docmanager.model.AppUser;
import com.pita.docmanager.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Log in, log out, change password, and create the first administrator. */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserService users;

    public AuthController(UserService users) {
        this.users = users;
    }

    /** user = null when nobody is logged in. */
    public record Status(boolean setupNeeded, UserView user) { }
    public record SetupRequest(String name, String email, String password) { }
    public record LoginRequest(String email, String password) { }
    public record PasswordRequest(String current, String next) { }

    @GetMapping("/status")
    public Status status(@AuthenticationPrincipal AppUser user) {
        return new Status(user == null && users.setupNeeded(), UserView.of(user));
    }

    @PostMapping("/setup")
    public UserView setup(@RequestBody SetupRequest req, HttpServletRequest request) {
        AppUser user = users.setup(req.name(), req.email(), req.password());
        SessionFilter.signIn(request, user);
        return UserView.of(user);
    }

    @PostMapping("/login")
    public UserView login(@RequestBody LoginRequest req, HttpServletRequest request) {
        AppUser user = users.login(req.email(), req.password());
        SessionFilter.signIn(request, user);
        return UserView.of(user);
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) session.invalidate();
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/password")
    public ResponseEntity<?> password(@RequestBody PasswordRequest req, @AuthenticationPrincipal AppUser user,
                                      HttpServletRequest request) {
        if (user == null) return ResponseEntity.status(401).build();
        AppUser saved = users.changePassword(user.id, req.current(), req.next());
        SessionFilter.signIn(request, saved);
        return ResponseEntity.ok(UserView.of(saved));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<?> notAllowed(IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }
}
