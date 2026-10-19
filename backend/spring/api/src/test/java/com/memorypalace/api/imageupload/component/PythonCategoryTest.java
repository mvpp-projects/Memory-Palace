package com.memorypalace.api.imageupload.component;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;

class PythonCategoryTest {
    @Test void reservedSuggestionsCannotBecomeSavedCategoryIds() {
        var json = new ObjectMapper().readTree("""
            {"context":{"suggested_categories":["all","AUTO","  get-together  ","party"]}}
            """);
        assertEquals("get-together", PythonImageAnalyzer.category(json));
    }

    @Test void noUsableSuggestionKeepsExistingCategory() {
        var json = new ObjectMapper().readTree("""
            {"context":{"suggested_categories":["auto","all",""]}}
            """);
        assertNull(PythonImageAnalyzer.category(json));
    }
}
