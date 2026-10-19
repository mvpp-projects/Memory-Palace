package com.memorypalace.api.imageupload.service;


import java.util.*;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Extracts descriptive evidence; pipeline diagnostics and unknown values are excluded. */
public final class ContextSearch {
    private static final ObjectMapper JSON = new ObjectMapper();
    public record Field(String name, String text) {}

    public static List<Field> fields(String raw) {
        if (raw == null || raw.isBlank()) return List.of();
        JsonNode root;
        try { root = JSON.readTree(raw); }
        catch (tools.jackson.core.JacksonException e) { return List.of(); }
        if (root == null) return List.of();
        // Accept stored pipeline output as well as the CLI's JSON export envelope.
        if (root.has("analysis")) root = root.path("analysis");
        if (root.has("output")) root = root.path("output");
        List<Field> fields = new ArrayList<>();
        JsonNode context = root.path("context");
        for (String name : List.of("caption", "scene", "setting", "objects", "activities", "visible_text", "suggested_categories")) {
            add(fields, "context." + name, context.path(name));
        }
        for (JsonNode event : context.path("events")) {
            for (String name : List.of("label", "evidence")) add(fields, "context.events." + name, event.path(name));
        }
        for (JsonNode person : context.path("people")) {
            for (String name : List.of("clothing", "activity", "position")) add(fields, "context.people." + name, person.path(name));
        }
        for (JsonNode person : root.path("person_detection").path("people")) {
            JsonNode attributes = person.path("attributes");
            for (String name : List.of("clothing", "accessories", "posture", "activity")) add(fields, "people." + name, attributes.path(name));
        }
        return List.copyOf(fields);
    }

    private static void add(List<Field> fields, String name, JsonNode value) {
        if (value.isString() && !value.asString().isBlank()) fields.add(new Field(name, value.asString()));
        else if (value.isArray()) for (JsonNode item : value) add(fields, name, item);
    }

}


