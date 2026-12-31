package com.pita.docmanager.service;

import com.pita.docmanager.model.MainCategory;
import com.pita.docmanager.model.ProjectDocument;
import com.pita.docmanager.repo.MainCategoryRepository;
import com.pita.docmanager.repo.ProjectDocumentRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.DirectoryNotEmptyException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.Set;
import java.util.Optional;
import java.util.UUID;

@Service
public class DocumentService {

    private static final Logger log = LoggerFactory.getLogger(DocumentService.class);

    private final ProjectDocumentRepository repo;
    private final MainCategoryRepository mainCategories;
    private final AiService ai;

    @Value("${app.storage.dir:uploads}")
    private String storageDir;

    @Value("${app.review.threshold:0.80}")
    private double threshold;

    public DocumentService(ProjectDocumentRepository repo, MainCategoryRepository mainCategories, AiService ai) {
        this.repo = repo;
        this.mainCategories = mainCategories;
        this.ai = ai;
    }

    /** The same content is already stored. The website shows the existing record and asks what to do. */
    public static class AlreadyStoredException extends Exception {
        public final transient ProjectDocument existing;

        AlreadyStoredException(ProjectDocument existing) {
            super("This file is already in the system.");
            this.existing = existing;
        }
    }

    /**
     * Stores a new file and lets the AI read it.
     * allowCopy = the user saw the warning about the same file and still wants to store it.
     * If something fails, neither the file nor the record is kept.
     */
    public ProjectDocument upload(MultipartFile file, String user, boolean allowCopy) throws IOException, AlreadyStoredException {
        String original = file.getOriginalFilename() == null
                ? "file" : Paths.get(file.getOriginalFilename()).getFileName().toString();
        byte[] bytes = file.getBytes();
        String hash = hashOf(new ByteArrayInputStream(bytes));
        if (!allowCopy) {
            Optional<ProjectDocument> same = repo.findFirstByContentHashOrderByIdAsc(hash);
            if (same.isPresent()) throw new AlreadyStoredException(same.get());
        }

        Path dir = Paths.get(storageDir);
        Files.createDirectories(dir);
        String stored = UUID.randomUUID() + "_" + original.replaceAll("[^A-Za-z0-9._-]", "_");

        ProjectDocument d = new ProjectDocument();
        d.originalFileName = original;
        d.storedFileName = stored;
        d.contentType = file.getContentType();
        d.contentHash = hash;
        d.uploadedBy = user;
        d.uploadedAt = LocalDateTime.now();
        try {
            Files.write(dir.resolve(stored), bytes);
            applyAiResult(d, ai.analyse(bytes, d.contentType, original, knowledge()));
            // The AI is sure: put the file in its folder without asking. Otherwise it waits for a person.
            if ("AUTO_ACCEPTED".equals(d.status)) moveToFolder(d);
            return repo.save(d);
        } catch (IOException | RuntimeException e) {
            removeFile(d); // no record was saved, so the file must not stay either
            throw e;
        }
    }

    /** Cleans up after a failed upload. The first error is the important one, so a second one is only logged. */
    private void removeFile(ProjectDocument d) {
        Optional<Path> path = pathOf(d);
        if (path.isEmpty()) return;
        try {
            Files.deleteIfExists(path.get());
            removeIfEmpty(path.get().getParent());
        } catch (IOException e) {
            log.warn("Could not remove the file of a failed upload: {}", e.getMessage());
        }
    }

    private static String hashOf(InputStream in) throws IOException {
        try (in) {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            byte[] part = new byte[65536];
            for (int n; (n = in.read(part)) > 0; ) sha.update(part, 0, n);
            return HexFormat.of().formatHex(sha.digest());
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e); // every Java version has SHA-256
        }
    }

    /** When the system starts: adds the content code to files that were uploaded before it was saved. */
    @EventListener(ApplicationReadyEvent.class)
    public void addMissingHashes() {
        for (ProjectDocument d : repo.findAllByContentHashIsNull()) {
            Optional<Path> path = pathOf(d);
            if (path.isEmpty()) continue;
            try {
                d.contentHash = hashOf(Files.newInputStream(path.get()));
                repo.save(d);
            } catch (IOException e) {
                log.warn("Could not read document {} to add its content code: {}", d.id, e.getMessage());
            }
        }
    }

    /** Reads an existing document again, e.g. after MOCK mode or when the AI limit was reached. */
    public Optional<ProjectDocument> readAgain(Long id) throws IOException {
        return readAgain(id, false);
    }

    /** For the Records Agent: only while the document waits for review, so a decision of staff is never touched. */
    public Optional<ProjectDocument> readAgainIfWaiting(Long id) throws IOException {
        return readAgain(id, true);
    }

    private Optional<ProjectDocument> readAgain(Long id, boolean onlyIfWaiting) throws IOException {
        Optional<StoredFile> found = findFile(id);
        if (found.isEmpty()) return Optional.empty();
        ProjectDocument d = found.get().document();
        AiService.AiResult r = ai.analyse(Files.readAllBytes(found.get().path()), d.contentType, d.originalFileName, knowledge());
        if (!r.readByAi) throw new IllegalStateException(r.source); // keep the old details
        // Load it again: staff may have changed or deleted the record while the AI was reading.
        Optional<ProjectDocument> now = repo.findById(id);
        if (now.isEmpty() || onlyIfWaiting && !"NEEDS_REVIEW".equals(now.get().status)) return Optional.empty();
        d = now.get();

        if ("CONFIRMED".equals(d.status)) { // staff already decided: only add what cannot change their decision
            d.summary = r.summary;
            d.mainPoints = r.mainPoints;
            if (d.projectYear != null && d.projectYear.equals(r.projectYear)) {
                d.yearProof = r.yearProof;
                d.yearPage = r.yearPage;
                d.yearReason = r.yearReason;
            }
        } else {
            applyAiResult(d, r);
            if ("AUTO_ACCEPTED".equals(d.status) || d.folder != null) moveToFolder(d);
        }
        return Optional.of(repo.save(d));
    }

    /**
     * For the Records Agent: changes only the project name, and only if it is still the old one.
     * With skipConfirmed, a record that staff confirmed stays as it is.
     */
    public boolean changeProjectName(Long id, String from, String to, boolean skipConfirmed) {
        Optional<ProjectDocument> found = repo.findById(id);
        if (found.isEmpty() || !Objects.equals(found.get().projectName, from)) return false;
        if (skipConfirmed && "CONFIRMED".equals(found.get().status)) return false;
        found.get().projectName = to;
        repo.save(found.get());
        return true;
    }

    /** The document with its main points. If it has none yet, the AI writes them now and they are saved. */
    public Optional<ProjectDocument> withMainPoints(Long id) throws Exception {
        Optional<StoredFile> found = findFile(id);
        if (found.isEmpty()) return Optional.empty();
        ProjectDocument d = found.get().document();
        if (d.mainPoints != null) return Optional.of(d);
        String points = ai.mainPoints(Files.readAllBytes(found.get().path()), d.contentType);
        // Load it again: staff may have changed the record while the AI was reading.
        return repo.findById(id).map(now -> {
            now.mainPoints = points;
            return repo.save(now);
        });
    }

    // ---------- What the AI decides ----------

    private void applyAiResult(ProjectDocument d, AiService.AiResult r) {
        d.projectName = r.projectName;
        d.projectYear = r.projectYear;
        d.yearProof = r.yearProof;
        d.yearPage = r.yearPage;
        d.yearReason = r.yearReason;
        d.category = tidyCategory(r.category);
        d.tags = cleanTags(String.join(",", r.tags));
        d.summary = r.summary;
        d.mainPoints = r.mainPoints;
        d.aiSource = r.source;
        double yearConfidence = r.yearConfidence;

        if (r.readByAi) {
            // Check the other files of the same project.
            List<ProjectDocument> related = relatedTo(d);
            List<Integer> years = related.stream().map(x -> x.projectYear).distinct().toList();
            if (d.projectYear == null && years.size() == 1) {
                d.projectYear = years.get(0);
                d.yearReason = "No year in this document. The related file " + related.get(0).originalFileName
                        + " of the same project shows " + d.projectYear + ".";
                yearConfidence = 0.80;
            } else if (d.projectYear != null && !years.isEmpty() && !years.contains(d.projectYear)) {
                d.yearReason = d.yearReason + " Note: the related file " + related.get(0).originalFileName
                        + " shows " + related.get(0).projectYear + ".";
            }
            followStaffChoiceForSessions(d);
            d.aiYear = d.projectYear;
            d.aiCategory = d.category;
        }
        d.confidence = d.projectYear == null ? Math.min(r.confidence, 0.20) : Math.min(r.confidence, yearConfidence);
        d.status = d.projectYear == null || d.confidence < threshold ? "NEEDS_REVIEW" : "AUTO_ACCEPTED";
    }

    /** A session of two years, such as 2025/2026, 2025/26 or 2025-2026. */
    private static final Pattern SESSION = Pattern.compile("\\b((?:19|20)\\d{2})\\s*[/\u2013-]\\s*((?:19|20)?\\d{2})\\b");

    /** The first year of the session in the proof, or 0 if the proof is not a session. */
    private static int sessionStart(String proof) {
        Matcher m = SESSION.matcher(proof == null ? "" : proof);
        if (!m.find()) return 0;
        int first = Integer.parseInt(m.group(1));
        return Integer.parseInt(m.group(2)) % 100 == (first + 1) % 100 ? first : 0;
    }

    /**
     * Learning from staff: if they corrected the year of a session before (first or second year),
     * the same choice is used for new sessions. This is done in code, so it always works.
     */
    private void followStaffChoiceForSessions(ProjectDocument d) {
        int start = sessionStart(d.yearProof);
        if (start == 0) return;
        for (ProjectDocument old : repo.findAll(Sort.by(Sort.Direction.DESC, "id"))) { // the newest correction wins
            int oldStart = sessionStart(old.yearProof);
            if (oldStart == 0 || !"CONFIRMED".equals(old.status) || old.aiYear == null || old.projectYear == null
                    || old.aiYear.equals(old.projectYear)) continue;
            int position = old.projectYear - oldStart; // 0 = first year, 1 = second year
            if (position != 0 && position != 1) continue;
            d.projectYear = start + position;
            d.yearReason = "The document shows a session of two years. Staff chose the " + (position == 0 ? "first" : "second")
                    + " year before (" + old.originalFileName + "), so the same rule is used here.";
            return;
        }
    }

    /** Accepted files with the same project name that have a year. */
    private List<ProjectDocument> relatedTo(ProjectDocument d) {
        String name = simple(d.projectName);
        if (name.isEmpty()) return List.of();
        return repo.findAllNewestFirst().stream()
                .filter(x -> !x.id.equals(d.id) && x.projectYear != null && !"NEEDS_REVIEW".equals(x.status))
                .filter(x -> simple(x.projectName).equals(name))
                .toList();
    }

    private static String simple(String s) {
        return s == null ? "" : s.toLowerCase().replaceAll("[^\\p{L}\\p{N}]", "");
    }

    /** Collects what the AI should know before it reads: categories, project names and staff corrections. */
    private AiService.Knowledge knowledge() {
        List<ProjectDocument> newest = repo.findAll(Sort.by(Sort.Direction.DESC, "id"));
        List<String> projects = newest.stream()
                .filter(d -> !"NEEDS_REVIEW".equals(d.status) && d.projectName != null && !d.projectName.isBlank())
                .map(d -> d.projectName).distinct().limit(100).toList();
        List<String> corrections = newest.stream()
                .filter(d -> "CONFIRMED".equals(d.status))
                .map(DocumentService::correction).filter(Objects::nonNull).limit(10).toList();
        List<String> names = categories().stream().map(Category::name).filter(c -> !"Other".equals(c)).toList();
        return new AiService.Knowledge(names, projects, corrections);
    }

    /** Describes how staff corrected the AI, or null if the AI was right. */
    private static String correction(ProjectDocument d) {
        List<String> changes = new ArrayList<>();
        if (d.aiYear != null && d.projectYear != null && !d.aiYear.equals(d.projectYear)) {
            changes.add("for the words \"" + d.yearProof + "\" the AI chose " + d.aiYear
                    + ", which was wrong. Staff changed the year to " + d.projectYear);
        }
        if (d.aiCategory != null && !d.aiCategory.equalsIgnoreCase(d.category)) {
            changes.add("the AI chose category " + d.aiCategory + ", but staff changed it to " + d.category);
        }
        return changes.isEmpty() ? null : "\"" + d.projectName + "\": " + String.join("; ", changes);
    }

    // ---------- Categories ----------

    /** The main categories of a new system. After that, the administrator manages them. */
    private static final List<String> FIRST_CATEGORIES = List.of(
            "Proposal", "Progress Report", "Final Report", "Letter or Memo", "Financial Document", "Other");

    public record Category(String name, long count, boolean createdByAi) { }

    @EventListener(ApplicationReadyEvent.class)
    public void addFirstCategories() {
        if (mainCategories.count() == 0) FIRST_CATEGORIES.forEach(c -> mainCategories.save(new MainCategory(c)));
    }

    /** The main categories in the order they were added, with "Other" at the end. */
    private List<String> mainNames() {
        List<String> names = new ArrayList<>(mainCategories.findAllByOrderByIdAsc().stream().map(c -> c.name).toList());
        names.remove("Other");
        names.add("Other");
        return names;
    }

    /** The main categories first, then the ones the AI created, with their number of documents. */
    public List<Category> categories() {
        Map<String, Long> counts = new LinkedHashMap<>();
        List<String> main = mainNames();
        main.forEach(c -> counts.put(c, 0L));
        Map<String, Long> extra = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        for (ProjectDocument d : repo.findAll()) {
            String c = d.category == null || d.category.isBlank() ? "Other" : d.category;
            if (counts.containsKey(c)) counts.merge(c, 1L, Long::sum);
            else extra.merge(c, 1L, Long::sum);
        }
        counts.putAll(extra);
        return counts.entrySet().stream()
                .map(e -> new Category(e.getKey(), e.getValue(), !main.contains(e.getKey()))).toList();
    }

    /** Makes a category name short and safe as a folder name, and reuses the existing spelling. */
    private String tidyCategory(String raw) {
        String c = raw == null ? "" : raw.replaceAll("[^\\p{L}\\p{N} &-]", " ").replaceAll("\\s+", " ").trim();
        if (c.length() > 40) c = c.substring(0, 40).trim();
        if (c.isEmpty() || c.matches("(?i)con|prn|aux|nul|com\\d|lpt\\d")) return "Other"; // names Windows does not allow
        String name = c;
        return categories().stream().map(Category::name).filter(x -> x.equalsIgnoreCase(name)).findFirst().orElse(name);
    }

    /**
     * For all staff: renames a category that the AI created. If the new name already exists, the two are merged.
     * The files move to the right folder. Returns the name that was used.
     */
    public String renameCategory(String from, String to) throws IOException {
        if (from == null || mainNames().stream().anyMatch(from::equalsIgnoreCase)) {
            throw new IllegalArgumentException("Only a category created by the AI can be renamed.");
        }
        return moveCategory(from, to);
    }

    /** For the administrator: the same, but also for the main categories. */
    public String renameAnyCategory(String from, String to) throws IOException {
        if (from == null || from.equalsIgnoreCase("Other")) {
            throw new IllegalArgumentException("\"Other\" cannot be renamed, because the system uses it when no category fits.");
        }
        return moveCategory(from, to);
    }

    /** For the administrator: adds a main category, or keeps one that the AI created. */
    public String addMainCategory(String raw) {
        String name = tidyCategory(raw); // the same spelling as the AI category, if there is one
        if (name.equals("Other")) throw new IllegalArgumentException("Write a category name with letters or numbers.");
        if (mainNames().contains(name)) throw new IllegalArgumentException("This category already exists.");
        mainCategories.save(new MainCategory(name));
        return name;
    }

    /** For the administrator: deletes a main category that has no documents. */
    public void deleteMainCategory(String name) {
        if ("Other".equals(name)) throw new IllegalArgumentException("\"Other\" cannot be deleted.");
        if (repo.findAll().stream().anyMatch(d -> name.equalsIgnoreCase(d.category))) {
            throw new IllegalArgumentException("This category still has documents. Merge it into another category instead.");
        }
        mainCategories.findAllByOrderByIdAsc().stream().filter(c -> c.name.equals(name)).forEach(mainCategories::delete);
    }

    private String moveCategory(String from, String to) throws IOException {
        if (to == null || to.isBlank()) throw new IllegalArgumentException("Write the new name.");
        List<Category> before = categories();
        if (before.stream().noneMatch(c -> c.name().equalsIgnoreCase(from))) throw new IllegalArgumentException("Category not found.");
        // The old spelling must not be reused, so that "minutes" can become "Minutes".
        String name = from.equalsIgnoreCase(to.trim()) ? to.trim() : tidyCategory(to);
        if (name.equals("Other") && !to.trim().equalsIgnoreCase("Other")) throw new IllegalArgumentException("Write a category name with letters or numbers.");
        boolean merge = !name.equalsIgnoreCase(from) && before.stream().anyMatch(c -> c.name().equals(name));
        for (MainCategory c : mainCategories.findAll()) {
            if (!c.name.equalsIgnoreCase(from)) continue;
            c.name = name;
            if (merge) mainCategories.delete(c);
            else mainCategories.save(c);
        }
        for (ProjectDocument d : repo.findAll()) {
            // A new name for the same category is not a mistake of the AI, so it must not count as a correction.
            boolean sameChoice = !merge && from.equalsIgnoreCase(d.aiCategory);
            if (sameChoice) d.aiCategory = name;
            if (!from.equalsIgnoreCase(d.category)) {
                if (sameChoice) repo.save(d);
                continue;
            }
            d.category = name;
            if (d.folder != null) moveToFolder(d);
            repo.save(d);
        }
        return name;
    }

    // ---------- Folders: uploads/{year}/{category} ----------

    /** Creates the folder if it does not exist yet, and moves the file into it. */
    private void moveToFolder(ProjectDocument d) throws IOException {
        if (d.projectYear == null) return;
        String folder = d.projectYear + "/" + d.category;
        Optional<Path> current = pathOf(d);
        if (current.isPresent()) {
            Path dir = Paths.get(storageDir).toAbsolutePath().normalize().resolve(folder);
            Path target = dir.resolve(current.get().getFileName());
            if (!target.equals(current.get())) {
                Files.createDirectories(dir);
                Files.move(current.get(), target);
                removeIfEmpty(current.get().getParent());
            }
            d.storedFileName = folder + "/" + target.getFileName();
        }
        d.folder = folder;
    }

    /** Removes a folder, and the year folder above it, when the last file has left. Never removes uploads itself. */
    private void removeIfEmpty(Path dir) throws IOException {
        Path main = Paths.get(storageDir).toAbsolutePath().normalize();
        try {
            for (Path p = dir; !p.equals(main) && p.startsWith(main); p = p.getParent()) Files.deleteIfExists(p);
        } catch (DirectoryNotEmptyException e) {
            // other files are still in this folder: keep it
        }
    }

    /** Each folder ("2026/Proposal") with its number of files. name = null means "not in a folder yet". */
    public List<CountItem> folders() {
        Map<String, Long> counts = new TreeMap<>();
        long waiting = 0;
        for (ProjectDocument d : repo.findAll()) {
            if (d.folder == null) waiting++;
            else counts.merge(d.folder, 1L, Long::sum);
        }
        List<CountItem> result = new ArrayList<>();
        counts.forEach((name, count) -> result.add(new CountItem(name, count)));
        if (waiting > 0) result.add(new CountItem(null, waiting));
        return result;
    }

    /** When the system starts: moves files from the older folder style (uploads or uploads/2026) to year/category. */
    @EventListener(ApplicationReadyEvent.class)
    public void updateOlderFolders() {
        for (ProjectDocument d : repo.findAll()) {
            boolean filed = d.folder != null || !"NEEDS_REVIEW".equals(d.status);
            if (!filed || d.projectYear == null || (d.projectYear + "/" + d.category).equals(d.folder)) continue;
            try {
                d.category = tidyCategory(d.category);
                moveToFolder(d);
                repo.save(d);
            } catch (IOException e) {
                log.warn("Could not move document {} to its folder: {}", d.id, e.getMessage());
            }
        }
    }

    /** Same as list(...) below, but only for one folder: "2026", "2026/Proposal", or "none" = not in a folder yet. */
    public List<ProjectDocument> list(String sort, String q, String category, String status,
                                      Integer yearFrom, Integer yearTo, String folder) {
        List<ProjectDocument> docs = list(sort, q, category, status, yearFrom, yearTo);
        if (folder == null || folder.isBlank()) return docs;
        return docs.stream()
                .filter(d -> "none".equals(folder) ? d.folder == null
                        : d.folder != null && (d.folder + "/").startsWith(folder + "/"))
                .toList();
    }

    /**
     * Lists documents. Every filter is optional (null or blank = not used).
     * When yearFrom or yearTo is given, documents without a year are left out.
     */
    public List<ProjectDocument> list(String sort, String q, String category, String status,
                                      Integer yearFrom, Integer yearTo) {
        List<ProjectDocument> all = "newest".equalsIgnoreCase(sort)
                ? repo.findAllNewestFirst() : repo.findAllOldestFirst();
        String[] words = (q == null || q.isBlank()) ? new String[0] : q.toLowerCase().trim().split("\\s+");
        boolean byCategory = category != null && !category.isBlank();
        boolean byStatus = status != null && !status.isBlank();
        return all.stream()
                .filter(d -> containsAll(d, words))
                .filter(d -> !byCategory || category.equalsIgnoreCase(d.category))
                .filter(d -> !byStatus || status.equalsIgnoreCase(d.status))
                .filter(d -> yearFrom == null || (d.projectYear != null && d.projectYear >= yearFrom))
                .filter(d -> yearTo == null || (d.projectYear != null && d.projectYear <= yearTo))
                .toList();
    }

    /**
     * Tidies a comma-separated tag list: trims spaces, removes empty and duplicate tags
     * (ignoring case) and keeps it within the 500-character database column.
     */
    private String cleanTags(String raw) {
        Set<String> seen = new LinkedHashSet<>();
        List<String> kept = new ArrayList<>();
        for (String part : raw.split(",")) {
            String tag = part.trim();
            if (!tag.isEmpty() && seen.add(tag.toLowerCase())) kept.add(tag);
        }
        String joined = String.join(", ", kept);
        while (joined.length() > 500 && !kept.isEmpty()) {
            kept.remove(kept.size() - 1);
            joined = String.join(", ", kept);
        }
        return joined;
    }

    /** Every search word must be somewhere in the record. */
    private static boolean containsAll(ProjectDocument d, String[] words) {
        String text = (d.projectName + " " + d.originalFileName + " " + d.category + " " + d.tags + " "
                + d.projectYear + " " + d.summary).toLowerCase();
        for (String word : words) if (!text.contains(word)) return false;
        return true;
    }

    public record CountItem(String name, long count) { }
    public record YearCount(int year, long count) { }

    /** Numbers for the dashboard. */
    public record Summary(long total,
                          long needsReview,
                          long confirmed,
                          long autoAccepted,
                          Double averageConfidence,
                          List<CountItem> byCategory,
                          List<YearCount> byYear,
                          long withoutYear,
                          /* Files read by the real AI (not MOCK), and how many of them needed no staff at all. */
                          long readByAi,
                          long doneByAi) { }

    public Summary summary() {
        List<ProjectDocument> all = repo.findAll();

        Map<String, Long> status = all.stream()
                .collect(Collectors.groupingBy(d -> d.status == null ? "" : d.status, Collectors.counting()));

        List<ProjectDocument> readByAi = all.stream()
                .filter(d -> d.aiSource != null && d.aiSource.startsWith("GEMINI")).toList();

        Map<Integer, Long> years = all.stream()
                .filter(d -> d.projectYear != null)
                .collect(Collectors.groupingBy(d -> d.projectYear, TreeMap::new, Collectors.counting()));

        return new Summary(
                all.size(),
                status.getOrDefault("NEEDS_REVIEW", 0L),
                status.getOrDefault("CONFIRMED", 0L),
                status.getOrDefault("AUTO_ACCEPTED", 0L),
                all.isEmpty() ? null : all.stream().mapToDouble(d -> d.confidence).average().orElse(0),
                categories().stream().map(c -> new CountItem(c.name(), c.count())).toList(),
                years.entrySet().stream().map(e -> new YearCount(e.getKey(), e.getValue())).toList(),
                all.stream().filter(d -> d.projectYear == null).count(),
                readByAi.size(),
                readByAi.stream().filter(d -> "AUTO_ACCEPTED".equals(d.status)).count());
    }

    /** A stored document together with the path of its file on disk. */
    public record StoredFile(ProjectDocument document, Path path) { }

    /** Finds the original uploaded file of a document. Empty if the record or the file is missing. */
    public Optional<StoredFile> findFile(Long id) {
        return repo.findById(id).flatMap(d -> pathOf(d).map(path -> new StoredFile(d, path)));
    }

    private Optional<Path> pathOf(ProjectDocument d) {
        if (d.storedFileName == null) return Optional.empty();
        Path dir = Paths.get(storageDir).toAbsolutePath().normalize();
        Path path = dir.resolve(d.storedFileName).normalize();
        if (!path.startsWith(dir) || !Files.isRegularFile(path)) return Optional.empty();
        return Optional.of(path);
    }

    /**
     * Deletes the record and its file in the uploads folder.
     * Returns false if no document has this id.
     */
    public boolean delete(Long id) throws IOException {
        Optional<ProjectDocument> found = repo.findById(id);
        if (found.isEmpty()) return false;
        Optional<StoredFile> file = findFile(id);
        repo.delete(found.get());
        if (file.isPresent()) {
            Files.deleteIfExists(file.get().path());
            removeIfEmpty(file.get().path().getParent());
        }
        return true;
    }

    public Optional<ProjectDocument> confirm(Long id, String projectName, Integer projectYear,
                                             String category, String tags, String user) throws IOException {
        // The form checks these too, but the server must never trust the browser.
        if (projectName != null && projectName.isBlank()) throw new IllegalArgumentException("Write the project name.");
        if (projectYear != null && (projectYear < 1950 || projectYear > 2100)) throw new IllegalArgumentException("The project year must be from 1950 to 2100.");
        if (category != null && category.isBlank()) throw new IllegalArgumentException("Choose a category.");
        Optional<ProjectDocument> found = repo.findById(id);
        if (found.isEmpty()) return found;
        ProjectDocument d = found.get();
        if (projectName != null) d.projectName = projectName;
        if (projectYear != null) d.projectYear = projectYear;
        if (category != null) d.category = tidyCategory(category);
        if (tags != null) d.tags = cleanTags(tags);
        d.status = "CONFIRMED";
        d.editedBy = user;
        d.editedAt = LocalDateTime.now();
        moveToFolder(d); // a corrected year or category also moves the file
        return Optional.of(repo.save(d));
    }
}
