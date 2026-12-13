package com.memorypalace.api.imageupload.service;

import dev.langchain4j.model.embedding.onnx.allminilml6v2q.AllMiniLmL6V2QuantizedEmbeddingModel;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.*;
import org.springframework.stereotype.Component;

/** Lazily loads the bundled ONNX model. No network calls or Python process. */
@Component
public class LocalEmbeddings {
    public static final String MODEL = "all-MiniLM-L6-v2-q";
    private AllMiniLmL6V2QuantizedEmbeddingModel model;
    private final Map<String, float[]> cache = new LinkedHashMap<>(128, 0.75f, true) {
        @Override protected boolean removeEldestEntry(Map.Entry<String, float[]> entry) { return size() > 4096; }
    };

    public synchronized float[] embed(String text) {
        String key;
        try { key = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
        float[] cached = cache.get(key);
        if (cached != null) return cached.clone();
        if (model == null) model = new AllMiniLmL6V2QuantizedEmbeddingModel();
        float[] vector = model.embed(text).content().vector();
        cache.put(key, vector);
        return vector.clone();
    }

    public static double cosine(float[] left, float[] right) {
        if (left.length != right.length || left.length == 0) throw new IllegalArgumentException("Incompatible embeddings");
        double dot = 0, a = 0, b = 0;
        for (int i = 0; i < left.length; i++) { dot += left[i] * right[i]; a += left[i] * left[i]; b += right[i] * right[i]; }
        return a == 0 || b == 0 ? 0 : Math.max(-1, Math.min(1, dot / Math.sqrt(a * b)));
    }
}
