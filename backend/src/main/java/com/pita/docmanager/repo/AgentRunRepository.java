package com.pita.docmanager.repo;

import com.pita.docmanager.model.AgentRun;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AgentRunRepository extends JpaRepository<AgentRun, Long> {
    Optional<AgentRun> findFirstByOrderByIdDesc();
    Optional<AgentRun> findFirstByStatusOrderByIdDesc(String status);
    List<AgentRun> findByStatus(String status);
}
