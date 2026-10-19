package com.memorypalace.api.imageupload.service;

import com.memorypalace.api.imageupload.entity.ImageUpload;
import com.memorypalace.api.imageupload.repository.ImageUploadRepository;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import org.springframework.web.server.ResponseStatusException;

class ImageSearchServiceTest {
    @Test void indexesEventLabelsAndEvidenceWithoutLikelihoodOrUncertainty() {
        var fields = ContextSearch.fields("""
            {"context":{"events":[{"label":"get-together","likelihood":"possible",
            "evidence":["People talking around snacks"]}],"uncertainties":["Exact occasion unclear"]}}
            """);
        assertEquals(List.of(new ContextSearch.Field("context.events.label", "get-together"),
            new ContextSearch.Field("context.events.evidence", "People talking around snacks")), fields);
    }

    @Test void extractsOnlyDescriptiveEvidenceFromRawAndExportedJson() {
        String raw = """
            {"context":{"caption":"A woodland path", "objects":["trees"], "scene":null,
            "uncertainties":["possible spaceship"]}, "model_id":"secret-model",
            "person_detection":{"people":[{"attributes":{"clothing":"red shirt","uncertainties":["blur"]}}]}}
            """;
        var fields = ContextSearch.fields(raw);
        assertEquals(fields, ContextSearch.fields("{\"analysis\":{\"output\":" + raw + "}}"));
        assertEquals(3, fields.size());
        assertTrue(fields.stream().anyMatch(f -> f.text().equals("red shirt")));
        assertTrue(ContextSearch.fields("invalid JSON").isEmpty());
        assertTrue(ContextSearch.fields(null).isEmpty());
    }

    @Test void ranksOwnedReadyImagesAndAppliesThresholdAndLimit() {
        var repo = mock(ImageUploadRepository.class);
        var embeddings = mock(LocalEmbeddings.class);
        var service = new ImageSearchService(repo, embeddings);
        var park = image("park", "A wooded park");
        var kitchen = image("kitchen", "A kitchen");
        var missing = image("missing", "unused"); missing.analysisJson = null;
        when(repo.findByOwner_EmailAndStatusOrderByCreatedAtDesc("owner@example.com", "ready"))
            .thenReturn(List.of(kitchen, park, missing));
        when(embeddings.embed("a stroll outside")).thenReturn(new float[]{1, 0});
        when(embeddings.embed("A wooded park. ")).thenReturn(new float[]{1, 0});
        when(embeddings.embed("A kitchen. ")).thenReturn(new float[]{0, 1});
        var result = service.search("owner@example.com", "a stroll outside", 1, 0.3);
        assertEquals(1, result.totalMatches());
        assertEquals("park", result.results().getFirst().id());
        assertEquals(1, result.results().getFirst().score(), 0.0001);
        verify(repo).findByOwner_EmailAndStatusOrderByCreatedAtDesc("owner@example.com", "ready");
        verifyNoMoreInteractions(repo);
        park.analysisJson = "{\"context\":{\"caption\":\"A kitchen\"}}";
        assertTrue(service.search("owner@example.com", "a stroll outside", 20).results().isEmpty());
    }

    @Test void validatesBeforeLoadingModelOrReadingDatabase() {
        var repo = mock(ImageUploadRepository.class);
        var embeddings = mock(LocalEmbeddings.class);
        var service = new ImageSearchService(repo, embeddings);
        assertThrows(ResponseStatusException.class, () -> service.search("user", " ", 20));
        assertThrows(ResponseStatusException.class, () -> service.search("user", "trees", 101));
        assertThrows(ResponseStatusException.class, () -> service.search("user", "trees", 20, Double.NaN));
        assertThrows(ResponseStatusException.class, () -> service.search(null, "trees", 20));
        verifyNoInteractions(repo, embeddings);
    }

    @Test void chunksPreserveLaterContextAndCosineIsNormalized() {
        var fields = List.of(new ContextSearch.Field("caption", "tree ".repeat(400)),
            new ContextSearch.Field("people.clothing", "red jacket"));
        var chunks = ImageSearchService.chunks(fields);
        assertTrue(chunks.size() > 1);
        assertTrue(chunks.getLast().text().contains("red jacket"));
        assertTrue(chunks.stream().allMatch(c -> c.text().length() <= 602));
        assertEquals(1, LocalEmbeddings.cosine(new float[]{2, 0}, new float[]{1, 0}));
    }

    @Test void realLocalModelRanksParaphraseAboveUnrelatedScene() {
        var model = new LocalEmbeddings();
        var query = model.embed("Someone strolling through woodland");
        var relevant = model.embed("A person walking along a path surrounded by trees.");
        var unrelated = model.embed("A birthday cake on a dining table inside a kitchen.");
        assertTrue(LocalEmbeddings.cosine(query, relevant) > LocalEmbeddings.cosine(query, unrelated) + 0.1);
        assertArrayEquals(relevant, model.embed("A person walking along a path surrounded by trees."));
    }

    private static ImageUpload image(String id, String caption) {
        var image = new ImageUpload(null, id + ".jpg", "image/jpeg", 100, "nature");
        image.id = id; image.status = "ready"; image.analysisStatus = "complete";
        image.analysisJson = "{\"context\":{\"caption\":\"" + caption + "\"}}";
        return image;
    }
}

