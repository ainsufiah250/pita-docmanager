package com.pita.docmanager.web;

import com.pita.docmanager.model.AppUser;
import com.pita.docmanager.model.ProjectDocument;
import com.pita.docmanager.service.DocumentService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/documents")
public class DocumentController {

    private static final Logger log = LoggerFactory.getLogger(DocumentController.class);
    private static final Set<String> ALLOWED = Set.of("application/pdf", "image/png", "image/jpeg");

    private final DocumentService service;

    public DocumentController(DocumentService service) {
        this.service = service;
    }

    /**
     * Upload a file: the AI extracts the project information and the record is saved.
     * If the same content is already stored, the answer is 409 with the existing record.
     * With ?allowCopy=true the file is stored anyway.
     */
    @PostMapping
    public ResponseEntity<?> upload(@RequestParam("file") MultipartFile file,
                                    @RequestParam(defaultValue = "false") boolean allowCopy,
                                    @AuthenticationPrincipal AppUser user) {
        if (file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "The file is empty."));
        }
        if (file.getContentType() == null || !ALLOWED.contains(file.getContentType())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Only PDF, PNG and JPG files are supported."));
        }
        try {
            return ResponseEntity.ok(service.upload(file, user.name, allowCopy));
        } catch (DocumentService.AlreadyStoredException e) {
            return ResponseEntity.status(409).body(Map.of("error", e.getMessage(), "existing", e.existing));
        } catch (Exception e) { // the disk or the database does not work
            log.error("Upload failed", e);
            return ResponseEntity.status(500).body(Map.of("error", "The file could not be stored, so nothing was saved. Please try again."));
        }
    }

    /**
     * List documents. sort=oldest (default) or newest. All filters are optional:
     * q = search text, category, status (AUTO_ACCEPTED / NEEDS_REVIEW / CONFIRMED),
     * yearFrom and yearTo = project year range (inclusive), folder = 2026 or 2026/Proposal, or none for files without a folder.
     */
    @GetMapping
    public List<ProjectDocument> list(@RequestParam(defaultValue = "oldest") String sort,
                                      @RequestParam(required = false) String q,
                                      @RequestParam(required = false) String category,
                                      @RequestParam(required = false) String status,
                                      @RequestParam(required = false) Integer yearFrom,
                                      @RequestParam(required = false) Integer yearTo,
                                      @RequestParam(required = false) String folder) {
        return service.list(sort, q, category, status, yearFrom, yearTo, folder);
    }

    /** The folders (year/category) and how many files each one has. */
    @GetMapping("/folders")
    public List<DocumentService.CountItem> folders() {
        return service.folders();
    }

    /** One document with its main points. The first time, the AI writes the points and they are saved. */
    @PostMapping("/{id}/main-points")
    public ResponseEntity<?> mainPoints(@PathVariable Long id) {
        try {
            return service.withMainPoints(id)
                    .<ResponseEntity<?>>map(ResponseEntity::ok)
                    .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "Document not found.")));
        } catch (Exception e) { // no key, no internet, or the AI limit is used up
            return ResponseEntity.status(503).body(Map.of("error", "The AI could not read this document now. Please try again in a few minutes."));
        }
    }

    /** The AI reads an existing document again. */
    @PostMapping("/{id}/read-again")
    public ResponseEntity<?> readAgain(@PathVariable Long id) throws Exception {
        try {
            return service.readAgain(id)
                    .<ResponseEntity<?>>map(ResponseEntity::ok)
                    .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "Document not found.")));
        } catch (IllegalStateException e) { // the AI could not be reached
            return ResponseEntity.status(503).body(Map.of("error", e.getMessage()));
        }
    }

    /** All categories, with the ones the AI created. */
    @GetMapping("/categories")
    public List<DocumentService.Category> categories() {
        return service.categories();
    }

    public record RenameRequest(String from, String to) { }

    /** Renames a category created by the AI, or merges it into an existing one. */
    @PutMapping("/categories")
    public ResponseEntity<?> renameCategory(@RequestBody RenameRequest req) throws Exception {
        try {
            return ResponseEntity.ok(Map.of("name", service.renameCategory(req.from(), req.to())));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    /**
     * Returns the original uploaded file.
     * Default: shown in the browser (inline). With ?download=true: saved as a file (attachment).
     */
    @GetMapping("/{id}/file")
    public ResponseEntity<?> file(@PathVariable Long id,
                                  @RequestParam(defaultValue = "false") boolean download) {
        return service.findFile(id)
                .<ResponseEntity<?>>map(f -> {
                    ProjectDocument d = f.document();
                    MediaType type = d.contentType != null
                            ? MediaType.parseMediaType(d.contentType)
                            : MediaType.APPLICATION_OCTET_STREAM;
                    ContentDisposition disposition = (download
                            ? ContentDisposition.attachment()
                            : ContentDisposition.inline())
                            .filename(d.originalFileName, StandardCharsets.UTF_8)
                            .build();
                    return ResponseEntity.ok()
                            .contentType(type)
                            .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                            .body(new FileSystemResource(f.path()));
                })
                .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "File not found.")));
    }

    /** Numbers for the dashboard: totals, counts by status, category and project year. */
    @GetMapping("/summary")
    public DocumentService.Summary summary() {
        return service.summary();
    }

    /** Deletes the document record and its stored file. */
    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) throws Exception {
        return service.delete(id)
                ? ResponseEntity.noContent().build()
                : ResponseEntity.status(404).body(Map.of("error", "Document not found."));
    }

    /** tags: comma-separated, e.g. "STEM, Outreach". Leave it out to keep the current tags; "" clears them. */
    public record ConfirmRequest(String projectName, Integer projectYear, String category, String tags) { }

    /** The user reviews the AI result and confirms or corrects it. */
    @PutMapping("/{id}/confirm")
    public ResponseEntity<?> confirm(@PathVariable Long id, @RequestBody ConfirmRequest req,
                                     @AuthenticationPrincipal AppUser user) throws Exception {
        try {
            return service.confirm(id, req.projectName(), req.projectYear(), req.category(), req.tags(), user.name)
                    .<ResponseEntity<?>>map(ResponseEntity::ok)
                    .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "Document not found.")));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }
}
