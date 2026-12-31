package com.pita.docmanager.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/** One line of the activity log: something the Records Agent looked at or did. */
@Entity
@Table(name = "agent_actions")
public class AgentAction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    public Long runId;
    public Long documentId;

    /** LOOK, FIX_NAME, READ_AGAIN, RECOMMEND, SKIP, CLOSE or PROBLEM */
    public String type;

    @Column(length = 1000)
    public String details;

    /** Only for FIX_NAME, so that it can be undone. */
    public String oldValue;
    public String newValue;

    public LocalDateTime doneAt;
    public LocalDateTime undoneAt;
    public String undoneBy;
}
