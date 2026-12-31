package com.pita.docmanager.repo;

import com.pita.docmanager.model.ProjectDocument;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface ProjectDocumentRepository extends JpaRepository<ProjectDocument, Long> {

    @Query("select d from ProjectDocument d order by d.projectYear asc nulls last, d.id asc")
    List<ProjectDocument> findAllOldestFirst();

    @Query("select d from ProjectDocument d order by d.projectYear desc nulls last, d.id desc")
    List<ProjectDocument> findAllNewestFirst();

    /** The first document with exactly this content. */
    Optional<ProjectDocument> findFirstByContentHashOrderByIdAsc(String contentHash);

    List<ProjectDocument> findAllByContentHashIsNull();
}
