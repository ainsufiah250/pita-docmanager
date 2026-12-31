package com.pita.docmanager.web;

import com.pita.docmanager.model.AppUser;

import java.time.LocalDateTime;

/** What the website may know about a user. The password hash is left out on purpose. */
public record UserView(Long id, String name, String email, AppUser.Role role, boolean active,
                       boolean mustChangePassword, LocalDateTime lastLoginAt) {

    static UserView of(AppUser u) {
        return u == null ? null
                : new UserView(u.id, u.name, u.email, u.role, u.active, u.mustChangePassword, u.lastLoginAt);
    }
}
