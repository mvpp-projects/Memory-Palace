package com.memorypalace.api.upload;

import com.memorypalace.api.file.entity.StoredFile;
import com.memorypalace.api.user.entity.UserAccount;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ByteArrayResource;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class ImageAnalysisTests {
    ImageUpload ready(String category) {
        var owner = new UserAccount("owner@example.com", "hash", "Owner");
        var u = new ImageUpload(owner, "a.jpg", "image/jpeg", 3, category);
        u.file = new StoredFile(owner, null, "a.jpg"); u.status = "ready";
        u.storageKey = "key"; u.analysisStatus = "queued"; u.analysisAvailableAt = Instant.now();
        return u;
    }
    @Test void categoryPrefersSpecificAndRejectsRelationshipLabels() {
        var mapper = new ObjectMapper();
        assertEquals("nature", PythonImageAnalyzer.category(mapper.readTree("""
            {"context":{"suggested_categories":["family","unknown","everyday","nature","quiet"]}}
            """)));
        assertNull(PythonImageAnalyzer.category(mapper.readTree("""
            {"context":{"suggested_categories":["friends"]}}
            """)));
    }
    @Test void claimsHaveLeasesAndStaleResultsCannotOverwrite() {
        var repo = mock(ImageUploadRepository.class);
        var u = ready("auto");
        when(repo.claimable(any(), any())).thenReturn(List.of(u));
        when(repo.lockById(u.id)).thenReturn(Optional.of(u));
        var jobs = new ImageAnalysisJobs(repo);
        var old = jobs.claim();
        assertEquals("running", u.analysisStatus);
        assertTrue(u.analysisAvailableAt.isAfter(Instant.now().plusSeconds(800)));
        var current = jobs.claim();
        jobs.finish(old, "old", "food", true, null);
        assertNull(u.analysisJson);
        jobs.finish(current, "{\"future_field\":true}", "nature", true, null);
        assertEquals("nature", u.categoryId);
        assertEquals("{\"future_field\":true}", u.analysisJson);
        assertEquals("complete", u.analysisStatus);
    }
    @Test void retriesRetainPartialOutputAndRespectManualCategory() {
        var repo = mock(ImageUploadRepository.class);
        var u = ready("family");
        when(repo.claimable(any(), any())).thenReturn(List.of(u));
        when(repo.lockById(u.id)).thenReturn(Optional.of(u));
        var jobs = new ImageAnalysisJobs(repo);
        for (int i = 0; i < 3; i++) jobs.finish(jobs.claim(), "partial", "nature", false, "pipeline_partial_or_failed");
        assertEquals("failed", u.analysisStatus);
        assertEquals("family", u.categoryId);
        assertEquals("nature", u.suggestedCategoryId);
        assertEquals("partial", u.analysisJson);
        assertEquals(3, u.analysisAttempts);
    }
    @Test void deletedUploadDiscardsResults() {
        var repo = mock(ImageUploadRepository.class);
        var u = ready("auto");
        when(repo.claimable(any(), any())).thenReturn(List.of(u));
        when(repo.lockById(u.id)).thenReturn(Optional.of(u));
        var jobs = new ImageAnalysisJobs(repo);
        var job = jobs.claim(); u.file.softDelete();
        jobs.finish(job, "data", "nature", true, null);
        assertNull(u.analysisJson);
    }
    @Test void pythonContractSendsOriginalAndKeepsUnknownFields() throws Exception {
        var storage = mock(ImageStorage.class);
        byte[] image = new byte[]{1,2,3};
        when(storage.read("key", false)).thenReturn(new ByteArrayResource(image));
        String hash = HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(image));
        String raw = "{\"schema_version\":\"1.3\",\"image_sha256\":\"" + hash + "\",\"status\":\"complete\","
            + "\"stages\":{\"vision\":{\"status\":\"complete\"}},\"context\":{\"suggested_categories\":[\"nature\"]},\"future_field\":42}";
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/analyze", exchange -> {
            byte[] received = exchange.getRequestBody().readAllBytes();
            byte[] response = raw.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(Arrays.equals(image, received) ? 200 : 400, response.length);
            exchange.getResponseBody().write(response); exchange.close();
        });
        server.start();
        try {
            var analyzer = new PythonImageAnalyzer(storage, "http://127.0.0.1:" + server.getAddress().getPort(), false);
            var result = analyzer.analyze("key");
            assertTrue(result.complete()); assertEquals("nature", result.category()); assertEquals(raw, result.raw());
        } finally { server.stop(0); }
    }
}
