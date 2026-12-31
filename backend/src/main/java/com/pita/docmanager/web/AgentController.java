package com.pita.docmanager.web;

import com.pita.docmanager.model.AppUser;
import com.pita.docmanager.service.AgentService;
import com.pita.docmanager.service.RecordsAgentService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/agent")
public class AgentController {

    private final AgentService agent;
    private final RecordsAgentService records;

    public AgentController(AgentService agent, RecordsAgentService records) {
        this.agent = agent;
        this.records = records;
    }

    public record ChatRequest(String message, List<AgentService.ChatMessage> history) { }

    /** Ask the AI agent a question about the documents. */
    @PostMapping("/chat")
    public ResponseEntity<?> chat(@RequestBody ChatRequest req) {
        if (req.message() == null || req.message().isBlank() || req.message().length() > 2000) {
            return ResponseEntity.badRequest().body(Map.of("error", "Write a question of up to 2000 characters."));
        }
        return ResponseEntity.ok(agent.chat(req.message().trim(), req.history()));
    }

    /** Ask a question about one document. The answer uses only the content of that file. */
    @PostMapping("/documents/{id}")
    public ResponseEntity<?> askDocument(@PathVariable Long id, @RequestBody ChatRequest req) {
        if (req.message() == null || req.message().isBlank() || req.message().length() > 2000) {
            return ResponseEntity.badRequest().body(Map.of("error", "Write a question of up to 2000 characters."));
        }
        try {
            return agent.askDocument(id, req.message().trim(), req.history())
                    .<ResponseEntity<?>>map(answer -> ResponseEntity.ok(Map.of("answer", answer)))
                    .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "Document not found.")));
        } catch (Exception e) { // no key, no internet, or the AI limit is used up
            return ResponseEntity.status(503).body(Map.of("error", "The AI could not answer now. Please try again in a few minutes."));
        }
    }

    // ---------- The Records Agent (it works by itself; see RecordsAgentService) ----------

    public record Decision(String reason) { }

    @GetMapping("/records")
    public RecordsAgentService.Overview records() {
        return records.overview();
    }

    @GetMapping("/records/count")
    public Map<String, Long> openRecommendations() {
        return Map.of("open", records.openCount());
    }

    /** Only for the CDO Office Manager (see SecurityConfig). */
    @PostMapping("/records/run")
    public ResponseEntity<?> run() {
        if (!records.startNow()) return ResponseEntity.status(409).body(Map.of("error", "The Records Agent is already working."));
        return ResponseEntity.accepted().body(Map.of("started", true));
    }

    @PostMapping("/records/recommendations/{id}/approve")
    public void approve(@PathVariable Long id, @AuthenticationPrincipal AppUser user) throws IOException {
        records.approve(id, user.name);
    }

    @PostMapping("/records/recommendations/{id}/reject")
    public void reject(@PathVariable Long id, @RequestBody Decision decision, @AuthenticationPrincipal AppUser user) {
        records.reject(id, user.name, decision.reason());
    }

    @PostMapping("/records/actions/{id}/undo")
    public void undo(@PathVariable Long id, @AuthenticationPrincipal AppUser user) {
        records.undo(id, user.name);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<?> notPossible(IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }
}
