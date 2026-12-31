package com.pita.docmanager.service;

import com.pita.docmanager.model.AppUser;
import com.pita.docmanager.model.AppUser.Role;
import com.pita.docmanager.repo.AppUserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/** Accounts: log in, passwords, and the user list of the administrator. */
@Service
public class UserService {

    private static final int MAX_TRIES = 5;
    private static final Duration LOCK_TIME = Duration.ofMinutes(1);

    private final AppUserRepository repo;
    private final PasswordEncoder encoder;
    private final String unknownUserHash;

    private record Failures(int count, Instant last) { }
    private final Map<String, Failures> failures = new ConcurrentHashMap<>();

    public UserService(AppUserRepository repo, PasswordEncoder encoder) {
        this.repo = repo;
        this.encoder = encoder;
        this.unknownUserHash = encoder.encode("no such user");
    }

    // ---------- Log in ----------

    /** true when there is no account yet, so the first administrator must be created. */
    public boolean setupNeeded() {
        return repo.count() == 0;
    }

    /** Creates the first administrator. Only works once. */
    public synchronized AppUser setup(String name, String email, String password) {
        if (!setupNeeded()) throw new IllegalArgumentException("The first CDO Office Manager account already exists. Please log in.");
        AppUser admin = create(name, email, password, Role.ADMIN, false);
        admin.lastLoginAt = admin.createdAt; // logged in directly after this
        return repo.save(admin);
    }

    /** Returns the user, or throws IllegalArgumentException with a message for the person. */
    public AppUser login(String email, String password) {
        String key = tidyEmail(email);
        Instant now = Instant.now();
        failures.values().removeIf(f -> f.last().plus(LOCK_TIME).isBefore(now));
        Failures before = failures.get(key);
        if (before != null && before.count() >= MAX_TRIES) {
            throw new IllegalArgumentException("Too many wrong tries. Wait one minute, then try again.");
        }
        Optional<AppUser> found = repo.findByEmail(key);
        // Always check a hash, so the answer takes the same time when the email does not exist.
        boolean correct = encoder.matches(password == null ? "" : password, found.map(u -> u.passwordHash).orElse(unknownUserHash));
        if (found.isEmpty() || !correct) {
            failures.merge(key, new Failures(1, now), (a, b) -> new Failures(a.count() + 1, now));
            throw new IllegalArgumentException("Wrong email or password.");
        }
        AppUser user = found.get();
        if (!user.active) throw new IllegalArgumentException("This account is not active. Ask the CDO Office Manager.");
        failures.remove(key);
        user.lastLoginAt = LocalDateTime.now();
        return repo.save(user);
    }

    public Optional<AppUser> find(Long id) {
        return repo.findById(id);
    }

    public AppUser changePassword(Long id, String current, String next) {
        AppUser user = get(id);
        if (!encoder.matches(current == null ? "" : current, user.passwordHash)) {
            throw new IllegalArgumentException("The current password is wrong.");
        }
        checkPassword(next);
        if (encoder.matches(next, user.passwordHash)) throw new IllegalArgumentException("Choose a password that is different from the current one.");
        user.passwordHash = encoder.encode(next);
        user.mustChangePassword = false;
        return repo.save(user);
    }

    // ---------- For the administrator ----------

    public List<AppUser> list() {
        return repo.findAllByOrderByNameAsc();
    }

    /** The temporary password is shown to the administrator one time only. */
    public record WithPassword(AppUser user, String temporaryPassword) { }

    public WithPassword add(String name, String email, Role role) {
        String password = randomPassword();
        return new WithPassword(create(name, email, password, role == null ? Role.STAFF : role, true), password);
    }

    public WithPassword resetPassword(Long id, Long adminId) {
        if (id.equals(adminId)) throw new IllegalArgumentException("Use \"Change password\" for your own account.");
        AppUser user = get(id);
        String password = randomPassword();
        user.passwordHash = encoder.encode(password);
        user.mustChangePassword = true;
        return new WithPassword(repo.save(user), password);
    }

    /** Changes the role or turns the account on or off. null = keep. */
    public AppUser update(Long id, Role role, Boolean active, Long adminId) {
        // Administrators cannot remove their own access, so there is always at least one administrator.
        if (id.equals(adminId)) throw new IllegalArgumentException("You cannot change your own role or status.");
        AppUser user = get(id);
        if (role != null) user.role = role;
        if (active != null) user.active = active;
        return repo.save(user);
    }

    // ---------- Helpers ----------

    private AppUser get(Long id) {
        return repo.findById(id).orElseThrow(() -> new IllegalArgumentException("User not found."));
    }

    private AppUser create(String name, String email, String password, Role role, boolean mustChange) {
        String cleanName = name == null ? "" : name.trim();
        String cleanEmail = tidyEmail(email);
        if (cleanName.isEmpty() || cleanName.length() > 100) throw new IllegalArgumentException("Write a name of up to 100 characters.");
        if (cleanEmail.length() > 150 || !cleanEmail.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")) {
            throw new IllegalArgumentException("Write a correct email address.");
        }
        checkPassword(password);
        if (repo.findByEmail(cleanEmail).isPresent()) throw new IllegalArgumentException("This email already has an account.");
        AppUser user = new AppUser();
        user.name = cleanName;
        user.email = cleanEmail;
        user.passwordHash = encoder.encode(password);
        user.role = role;
        user.mustChangePassword = mustChange;
        user.createdAt = LocalDateTime.now();
        return repo.save(user);
    }

    private static String tidyEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase();
    }

    /** BCrypt can only use the first 72 bytes, so longer passwords are refused. */
    private static void checkPassword(String password) {
        if (password == null || password.length() < 8 || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("The password must have 8 to 72 characters.");
        }
    }

    /** 12 letters and numbers, without the ones that look the same (0/O, 1/l/I). */
    private static String randomPassword() {
        String letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
        SecureRandom random = new SecureRandom();
        StringBuilder password = new StringBuilder();
        for (int i = 0; i < 12; i++) password.append(letters.charAt(random.nextInt(letters.length())));
        return password.toString();
    }
}
