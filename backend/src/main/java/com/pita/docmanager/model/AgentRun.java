package com.pita.docmanager.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/** One check of the Records Agent, from its start to its briefing. */
@Entity
@Table(name = "agent_runs")
public class AgentRun {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    /** SCHEDULE, UPLOAD or MANUAL */
    public String startedBy;

    /** RUNNING, DONE or FAILED */
    public String status;

    /** False when the AI did not answer and only the rule checks were used. */
    public boolean aiUsed;

    public int recordsChecked;

    /** The newest document this check has seen. A newer one starts the next check. */
    public long lastDocumentId;

    public LocalDateTime startedAt;
    public LocalDateTime finishedAt;

    @Column(length = 2000)
    public String briefing;
}
