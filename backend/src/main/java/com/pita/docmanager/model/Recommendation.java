package com.pita.docmanager.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/** A change that the Records Agent proposes. Nothing happens until a person approves it. */
@Entity
@Table(name = "recommendations")
public class Recommendation {

    public enum Type { MISSING_REPORT, YEAR_CONFLICT, DUPLICATE, SAME_CATEGORY, WAITING_REVIEW }

    public enum Status { OPEN, APPROVED, REJECTED, CLOSED, OUT_OF_DATE }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    public Long runId;

    @Column(length = 30)
    public String type;

    /** The same problem always gets the same key, so it is not recommended twice. */
    @Column(length = 600)
    public String problemKey;

    /** A short code of the documents as they were. If it is different later, the records were changed. */
    @Column(length = 64)
    public String recordsState;

    @Column(length = 400)
    public String title;
    @Column(length = 1200)
    public String reason;
    @Column(length = 1200)
    public String proof;

    /** What an approval changes: a category to merge (old into new), or the new project year. */
    public String oldValue;
    public String newValue;

    /** The documents concerned, and the ones that an approval changes. Numbers with commas. */
    @Column(length = 2000)
    public String documentIds;
    @Column(length = 2000)
    public String targetIds;

    /** RULE or AI */
    public String foundBy;

    @Column(length = 20)
    public String status;

    public LocalDateTime createdAt;
    public LocalDateTime decidedAt;
    public String decidedBy;
    @Column(length = 300)
    public String decisionNote;
}
