package com.pita.docmanager.repo;

import com.pita.docmanager.model.AgentAction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AgentActionRepository extends JpaRepository<AgentAction, Long> {
    List<AgentAction> findTop60ByOrderByIdDesc();
    List<AgentAction> findByType(String type);
}
