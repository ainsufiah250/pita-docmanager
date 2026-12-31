package com.pita.docmanager.repo;

import com.pita.docmanager.model.Recommendation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface RecommendationRepository extends JpaRepository<Recommendation, Long> {
    List<Recommendation> findByStatusOrderByIdDesc(String status);
    List<Recommendation> findTop20ByStatusNotOrderByDecidedAtDesc(String status);
    Optional<Recommendation> findFirstByProblemKeyOrderByIdDesc(String problemKey);
}
