package com.pita.docmanager.web;

import com.pita.docmanager.model.AppUser;
import com.pita.docmanager.service.DocumentService;
import com.pita.docmanager.service.UserService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.util.List;
import java.util.Map;

/** Only for administrators (see SecurityConfig): user accounts and categories. */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final UserService users;
    private final DocumentService documents;

    public AdminController(UserService users, DocumentService documents) {
        this.users = users;
        this.documents = documents;
    }

    // ---------- Users ----------

    public record NewUser(String name, String email, AppUser.Role role) { }
    public record UserChange(AppUser.Role role, Boolean active) { }
    public record WithPassword(UserView user, String temporaryPassword) { }

    @GetMapping("/users")
    public List<UserView> users() {
        return users.list().stream().map(UserView::of).toList();
    }

    @PostMapping("/users")
    public WithPassword addUser(@RequestBody NewUser req) {
        return view(users.add(req.name(), req.email(), req.role()));
    }

    @PutMapping("/users/{id}")
    public UserView changeUser(@PathVariable Long id, @RequestBody UserChange req, @AuthenticationPrincipal AppUser admin) {
        return UserView.of(users.update(id, req.role(), req.active(), admin.id));
    }

    @PostMapping("/users/{id}/reset-password")
    public WithPassword resetPassword(@PathVariable Long id, @AuthenticationPrincipal AppUser admin) {
        return view(users.resetPassword(id, admin.id));
    }

    private static WithPassword view(UserService.WithPassword r) {
        return new WithPassword(UserView.of(r.user()), r.temporaryPassword());
    }

    // ---------- Categories (the list itself is GET /api/documents/categories) ----------

    public record NewCategory(String name) { }

    /** Adds a main category, or keeps one that the AI created as a main category. */
    @PostMapping("/categories")
    public Map<String, String> addCategory(@RequestBody NewCategory req) {
        return Map.of("name", documents.addMainCategory(req.name()));
    }

    /** Renames any category except "Other", or merges it into an existing one. */
    @PutMapping("/categories")
    public Map<String, String> renameCategory(@RequestBody DocumentController.RenameRequest req) throws IOException {
        return Map.of("name", documents.renameAnyCategory(req.from(), req.to()));
    }

    @DeleteMapping("/categories")
    public ResponseEntity<Void> deleteCategory(@RequestParam String name) {
        documents.deleteMainCategory(name);
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<?> notAllowed(IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }
}
