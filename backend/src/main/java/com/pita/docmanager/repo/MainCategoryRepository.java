package com.pita.docmanager.repo;

import com.pita.docmanager.model.MainCategory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MainCategoryRepository extends JpaRepository<MainCategory, Long> {
    List<MainCategory> findAllByOrderByIdAsc();
}
