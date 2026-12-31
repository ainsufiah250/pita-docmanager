package com.pita.docmanager.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/** A person who can log in. */
@Entity
@Table(name = "app_users")
public class AppUser {

    public enum Role { STAFF, ADMIN }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    @Column(nullable = false, length = 100)
    public String name;

    /** Always saved in small letters. Used to log in. */
    @Column(nullable = false, unique = true, length = 150)
    public String email;

    /** The BCrypt hash. The real password is never saved. */
    @Column(nullable = false, length = 100)
    public String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    public Role role;

    /** false = the person cannot log in any more, but the account is kept. */
    @Column(nullable = false)
    public boolean active = true;

    /** true = the password was made by the administrator, so the person must choose a new one first. */
    @Column(nullable = false)
    public boolean mustChangePassword;

    public LocalDateTime createdAt;
    public LocalDateTime lastLoginAt;
}
