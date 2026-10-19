package com.memorypalace.api.imageupload.service;

import com.memorypalace.api.imageupload.repository.ImageUploadRepository;
import java.time.Instant;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ImageSearchService {
    private final ImageUploadRepository uploads;
    private final LocalEmbeddings embeddings;
    public ImageSearchService(ImageUploadRepository uploads, LocalEmbeddings embeddings) { this.uploads = uploads; this.embeddings = embeddings; }
    public record Hit(String id, String title, String categoryId, Instant createdAt,
                      String thumbnailUrl, String originalUrl, String analysisStatus,
                      double score, List<String> matchedFields, String snippet) {}
    public record Results(String query, String model, double minScore, int totalMatches, List<Hit> results) {}

    @Transactional(readOnly = true)
    public Results search(String email, String query, int limit) {
        return search(email, query, limit, 0.3);
    }

    @Transactional(readOnly = true)
    public Results search(String email, String query, int limit, double minScore) {
        if (email == null || email.isBlank()) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        if (query == null || query.isBlank() || query.length() > 500 || limit < 1 || limit > 100)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Provide a query of 1–500 characters and a limit of 1–100.");
        if (!Double.isFinite(minScore) || minScore < 0 || minScore > 1)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "minScore must be between 0 and 1.");
        float[] queryVector = embeddings.embed(query.trim());
        List<Hit> hits = new ArrayList<>();
        // Ownership and deletion filtering happen in SQL, before any JSON is inspected.
        for (var upload : uploads.findByOwner_EmailAndStatusOrderByCreatedAtDesc(email, "ready")) {
            var fields = ContextSearch.fields(upload.analysisJson);
            double score = -1;
            Chunk best = null;
            for (var chunk : chunks(fields)) {
                double similarity = LocalEmbeddings.cosine(queryVector, embeddings.embed(chunk.text()));
                if (similarity > score) { score = similarity; best = chunk; }
            }
            if (best == null || score < minScore) continue;
            String base = "/api/uploads/" + upload.id;
            hits.add(new Hit(upload.id, upload.filename, upload.categoryId, upload.createdAt,
                base + "/thumbnail", base + "/original", upload.analysisStatus,
                score, best.fields(), best.text().substring(0, Math.min(300, best.text().length()))));
        }
        hits.sort(Comparator.comparingDouble(Hit::score).reversed()
            .thenComparing(Hit::createdAt, Comparator.reverseOrder()).thenComparing(Hit::id));
        return new Results(query.trim(), LocalEmbeddings.MODEL, minScore, hits.size(), hits.stream().limit(limit).toList());
    }

    record Chunk(String text, List<String> fields) {}
    // Short chunks keep later descriptions searchable instead of truncating the full JSON.
    static List<Chunk> chunks(List<ContextSearch.Field> fields) {
        List<Chunk> result = new ArrayList<>();
        StringBuilder text = new StringBuilder();
        Set<String> names = new LinkedHashSet<>();
        for (var field : fields) {
            for (int offset = 0; offset < field.text().length(); offset += 400) {
                String part = field.text().substring(offset, Math.min(offset + 400, field.text().length()));
                if (text.length() + part.length() > 600 && !text.isEmpty()) {
                    result.add(new Chunk(text.toString(), List.copyOf(names))); text.setLength(0); names.clear();
                }
                text.append(part).append(". "); names.add(field.name());
            }
        }
        if (!text.isEmpty()) result.add(new Chunk(text.toString(), List.copyOf(names)));
        return result;
    }
}
