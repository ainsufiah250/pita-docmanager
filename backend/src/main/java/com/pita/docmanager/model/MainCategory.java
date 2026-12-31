package com.pita.docmanager.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * A main category, managed by the administrator. It stays even when it has no documents.
 * A category that is used by a document but is not in this table was created by the AI.
 */
@Entity
@Table(name = "main_categories")
public class MainCategory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    @Column(nullable = false, unique = true, length = 40)
    public String name;

    public MainCategory() { }

    public MainCategory(String name) {
        this.name = name;
    }
}
