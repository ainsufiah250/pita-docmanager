package com.pita.docmanager.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/** One uploaded project file and the information the AI extracted from it. */
@Entity
@Table(name = "project_documents")
public class ProjectDocument {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    public String originalFileName;
    public String storedFileName;
    public String contentType;

    public String projectName;
    public Integer projectYear;
    public String category;

    @Column(length = 500)
    public String tags;

    public double confidence;

    /** AUTO_ACCEPTED, NEEDS_REVIEW or CONFIRMED */
    public String status;

    /** GEMINI or MOCK */
    @Column(length = 300)
    public String aiSource;

    /** Folder the file is in, e.g. "2026/Proposal". Empty (null) = not in a folder yet. */
    public String folder;

    /** The words in the document that prove the year, the page, and the AI's reason. */
    @Column(length = 300)
    public String yearProof;
    public Integer yearPage;
    @Column(length = 1200)
    public String yearReason;

    /** Short summary written by the AI. */
    @Column(length = 1500)
    public String summary;

    /** The main points of the document, one per line. Empty (null) = not written by the AI yet. */
    @Column(length = 2000)
    public String mainPoints;

    /** What the AI decided at first. If staff change it, the difference teaches the AI. Empty in MOCK mode. */
    public Integer aiYear;
    public String aiCategory;

    /** Who uploaded the file. Empty (null) for files from before this was recorded. */
    @Column(length = 100)
    public String uploadedBy;
    public LocalDateTime uploadedAt;

    /** The last person who confirmed or changed the details, and when. */
    @Column(length = 100)
    public String editedBy;
    public LocalDateTime editedAt;

    /** SHA-256 code of the file content. Two files with the same code are the same file. */
    @JsonIgnore
    @Column(length = 64)
    public String contentHash;
}
