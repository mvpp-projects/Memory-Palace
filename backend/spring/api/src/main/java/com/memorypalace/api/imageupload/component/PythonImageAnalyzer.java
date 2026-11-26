package com.memorypalace.api.imageupload.component;

import com.memorypalace.api.imageupload.service.ImageUploadService;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.HexFormat;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Component
public class PythonImageAnalyzer {
    private final ImageStorage storage;
    private final URI endpoint;
    private final HttpClient client = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(5))
        .build();
    private final ObjectMapper mapper = new ObjectMapper();

    public PythonImageAnalyzer(
        ImageStorage storage,
        @Value("${analysis.python-url:http://127.0.0.1:8001}") String base,
        @Value("${analysis.include-people:true}") boolean people
    ) {
        this.storage = storage;
        endpoint = URI.create(
            base
                + "/v1/analyze?include_vision=true&include_people="
                + people
                + "&describe_people="
                + people
        );
    }

    public record Result(String raw, String category, boolean complete) {}

    public Result analyze(String key) throws Exception {
        byte[] bytes;
        try (var input = storage.read(key, false).getInputStream()) {
            bytes = input.readNBytes((int) LocalImageStorage.MAX_BYTES + 1);
        }
        if (bytes.length > LocalImageStorage.MAX_BYTES) {
            throw new IllegalStateException("Image too large");
        }

        var request = HttpRequest.newBuilder(endpoint)
            .timeout(Duration.ofMinutes(10))
            .header("Content-Type", "application/octet-stream")
            .POST(HttpRequest.BodyPublishers.ofByteArray(bytes))
            .build();
        var response = client.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) {
            throw new IllegalStateException("Python HTTP " + response.statusCode());
        }
        if (response.body().length() > 2_000_000) {
            throw new IllegalStateException("Analysis too large");
        }

        var root = mapper.readTree(response.body());
        String hash = HexFormat.of().formatHex(
            MessageDigest.getInstance("SHA-256").digest(bytes)
        );
        if (!hash.equals(root.path("image_sha256").asString())
            || !root.path("schema_version").asString().startsWith("1.")) {
            throw new IllegalStateException("Analysis contract mismatch");
        }

        boolean visionComplete = "complete".equals(
            root.path("stages").path("vision").path("status").asString()
        );
        return new Result(
            response.body(),
            visionComplete ? category(root) : null,
            "complete".equals(root.path("status").asString()) && visionComplete
        );
    }

    static String category(JsonNode root) {
        var values = root.path("context").path("suggested_categories");
        if (!values.isArray()) {
            return null;
        }

        String fallback = null;
        for (var value : values) {
            String candidate = value.asString();
            if (!ImageUploadService.CATEGORIES.contains(candidate)
                || candidate.equals("family")
                || candidate.equals("friends")) {
                continue;
            }
            if (!candidate.equals("everyday")) {
                return candidate;
            }
            fallback = candidate;
        }
        return fallback;
    }
}
