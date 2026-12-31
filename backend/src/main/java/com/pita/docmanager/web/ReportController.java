package com.pita.docmanager.web;

import com.pita.docmanager.model.ProjectDocument;
import com.pita.docmanager.service.DocumentService;
import com.pita.docmanager.service.ReportService;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/reports")
public class ReportController {

    private final DocumentService documents;
    private final ReportService reports;

    public ReportController(DocumentService documents, ReportService reports) {
        this.documents = documents;
        this.reports = reports;
    }

    /** Download a report. format = excel or pdf. Uses the same filters as GET /api/documents. */
    @GetMapping("/{format}")
    public ResponseEntity<?> report(@PathVariable String format,
                                    @RequestParam(defaultValue = "oldest") String sort,
                                    @RequestParam(required = false) String q,
                                    @RequestParam(required = false) String category,
                                    @RequestParam(required = false) String status,
                                    @RequestParam(required = false) Integer yearFrom,
                                    @RequestParam(required = false) Integer yearTo,
                                    @RequestParam(required = false) String folder) throws Exception {
        List<ProjectDocument> docs = documents.list(sort, q, category, status, yearFrom, yearTo, folder);
        return switch (format) {
            case "excel" -> file(reports.excel(docs), "xlsx",
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
            case "pdf" -> file(reports.pdf(docs), "pdf", "application/pdf");
            default -> ResponseEntity.badRequest().body(Map.of("error", "The format must be excel or pdf."));
        };
    }

    private ResponseEntity<byte[]> file(byte[] bytes, String extension, String type) {
        String name = "project-report-" + LocalDate.now() + "." + extension;
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(type))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name).build().toString())
                .body(bytes);
    }
}
