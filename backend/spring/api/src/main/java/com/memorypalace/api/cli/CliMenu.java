package com.memorypalace.api.cli;

import com.memorypalace.api.upload.ImageUploadService;
import java.io.*;
import java.nio.file.*;
import java.util.Map;
import org.springframework.context.ApplicationContext;
import tools.jackson.databind.ObjectMapper;

final class CliMenu {
    private final ImagePipelineCli.CliInput io;
    private final String owner;
    private final ApplicationContext context;
    private final ObjectMapper json = new ObjectMapper();
    CliMenu(ImagePipelineCli.CliInput io, String owner, ApplicationContext context) {
        this.io = io; this.owner = owner; this.context = context;
    }
    void show() {
        io.printf("""

            MEMORY PALACE — DEMO MENU
             1  Upload image and categorise     POST /api/uploads + PUT /{id}/content
             2  List uploaded images           GET /api/uploads
             3  View analysis and category     GET /api/uploads/{id}/analysis
             4  Retry image analysis           POST /api/uploads/{id}/analysis/retry
             5  Export full analysis JSON
             6  Save original or thumbnail     GET /api/uploads/{id}/original|thumbnail
             7  Delete uploaded image          DELETE /api/uploads/{id}
             8  Files                          /api/files
             9  Folders                        /api/folders
            10  Tags                           /api/tags
            11  My account                     GET /api/users/me
            12  Batch upload folder            3 Java worker threads + live progress
             0  Logout and exit
            Choose a number, type menu, or use analyze/process/status commands.
            Actions call the same backend services locally; no HTTP server is required.
            """);
    }
    private String ask(String prompt) throws IOException {
        String value = io.readLine(prompt);
        if (value == null) throw new EOFException("Input closed");
        return value.trim();
    }
    private String required(String prompt) throws IOException {
        String value = ask(prompt);
        if (value.isBlank()) throw new IllegalArgumentException("A value is required");
        return value;
    }
    private Long number(String prompt, boolean optional) throws IOException {
        String value = ask(prompt);
        if (optional && value.isBlank()) return null;
        long id = Long.parseLong(value);
        if (id <= 0) throw new IllegalArgumentException("ID must be positive");
        return id;
    }
    private boolean confirm() throws IOException { return ask("Confirm deletion (yes/no): ").equalsIgnoreCase("yes"); }
    private void print(Object value) { io.printf("%s%n", json.writerWithDefaultPrettyPrinter().writeValueAsString(value)); }
    void select(String selection) throws IOException {
        var uploads = context.getBean(ImageUploadService.class);
        switch (selection) {
            case "1" -> {
                String path = required("Image path: ");
                if (path.startsWith("\"") && path.endsWith("\"")) path = path.substring(1, path.length()-1);
                String category = ask("Category [auto]: ");
                if (category.isBlank()) category = "auto";
                ImagePipelineCli.execute(new ImagePipelineCli.Options("analyze", Map.of("image", path, "category", category)), owner, context, false);
            }
            case "2" -> {
                var rows = uploads.list(owner);
                if (rows.isEmpty()) io.printf("No uploaded images yet.%n");
                for (var row : rows) io.printf("Upload ID: %s | %s | category=%s | analysis=%s | File ID: %s%n", row.id(), row.title(), row.categoryId(), row.analysisStatus(), row.fileId());
            }
            case "3", "4" -> ImagePipelineCli.execute(new ImagePipelineCli.Options(selection.equals("3") ? "status" : "process",
                Map.of("id", required("Upload ID: "))), owner, context);
            case "5" -> {
                var analysis = uploads.analysis(owner, required("Upload ID: "));
                Path destination = Path.of(required("New JSON file path: "));
                Files.writeString(destination, json.writerWithDefaultPrettyPrinter().writeValueAsString(analysis), StandardOpenOption.CREATE_NEW);
                io.printf("Analysis exported to %s%n", destination.toAbsolutePath());
            }
            case "6" -> {
                String id = required("Upload ID: ");
                String variant = ask("Variant [original/thumbnail]: ");
                if (!variant.equals("original") && !variant.equals("thumbnail")) throw new IllegalArgumentException("Choose original or thumbnail");
                Path destination = Path.of(required("New destination file path: "));
                try (var input = uploads.content(owner, id, variant.equals("thumbnail")).getInputStream()) { Files.copy(input, destination); }
                io.printf("Saved %s%n", destination.toAbsolutePath());
            }
            case "7" -> { String id = required("Upload ID: "); if (confirm()) { uploads.delete(owner, id); io.printf("Image moved to trash.%n"); } }
            case "8" -> catalog("files");
            case "9" -> catalog("folders");
            case "10" -> catalog("tags");
            case "11" -> print(context.getBean(CliCatalog.class).run("profile", owner, null, null, null));
            case "12" -> batch(uploads);
            default -> io.printf("Unknown menu choice.%n");
        }
    }
    private void batch(ImageUploadService uploads) throws IOException {
        String directory = required("Folder containing JPEG/PNG images: ");
        if (directory.startsWith("\"") && directory.endsWith("\"")) directory = directory.substring(1, directory.length()-1);
        var paths = BatchImageUploader.discover(Path.of(directory));
        if (paths.isEmpty()) { io.printf("No JPEG/PNG files found in that folder (subfolders are not scanned).%n"); return; }
        io.printf("Found %d images. Uploading as %s with 3 platform threads; category=auto.%n", paths.size(), owner);
        BatchImageUploader.Summary summary;
        try { summary = BatchImageUploader.upload(paths, owner, "auto", uploads, message -> io.printf("%s%n", message)); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new IOException("Batch interrupted; inspect saved uploads before retrying", e); }
        io.printf("Batch upload finished: %d saved, %d failed.%n", summary.succeeded(), summary.failed());
        if (summary.succeeded() == 0) return;
        if (ask("Run queued analysis sequentially now? [Y/n]: ").equalsIgnoreCase("n")) {
            io.printf("Analysis remains queued. Use menu 4 or an enabled Spring web worker to process it.%n");
            return;
        }
        int index = 0;
        var jobs = context.getBean(com.memorypalace.api.upload.ImageAnalysisJobs.class);
        var processor = context.getBean(com.memorypalace.api.upload.ImageAnalysisProcessor.class);
        for (var item : summary.items()) {
            if (!item.saved()) continue;
            io.printf("Analysis %d/%d: %s | Upload ID: %s%n", ++index, summary.succeeded(), item.path().getFileName(), item.uploadId());
            try {
                processor.process(jobs.claimOwned(item.uploadId(), owner));
                var result = uploads.get(owner, item.uploadId());
                io.printf("Upload ID: %s | category=%s | analysis=%s%n", result.id(), result.categoryId(), result.analysisStatus());
            } catch (Exception e) { io.printf("Analysis could not finish for %s: %s%n", item.uploadId(), e.getMessage()); }
        }
    }
    private void catalog(String area) throws IOException {
        String[] actions = switch(area) {
            case "files" -> new String[]{"list", "create", "get", "rename", "move", "delete", "versions", "addTag", "removeTag"};
            case "folders" -> new String[]{"list", "create", "rename", "move", "delete"};
            default -> new String[]{"list", "create", "rename", "delete"};
        };
        io.printf("%s actions (0 = back):%n", area);
        for (int i=0; i<actions.length; i++) io.printf("%d  %s%n", i+1, actions[i]);
        int choice = Integer.parseInt(required("Action: "));
        if (choice == 0) return;
        if (choice < 1 || choice > actions.length) throw new IllegalArgumentException("Invalid action");
        String action = actions[choice-1];
        Long id = action.equals("list") || action.equals("create") ? null : number("ID: ", false);
        String name = action.equals("create") || action.equals("rename") ? required("Name: ") : null;
        Long target = null;
        if ((area.equals("files") && (action.equals("list") || action.equals("create") || action.equals("move")))
            || (area.equals("folders") && (action.equals("create") || action.equals("move"))))
            target = number("Folder/parent ID (blank for none/all): ", true);
        if (action.equals("addTag") || action.equals("removeTag")) target = number("Tag ID: ", false);
        if (action.equals("delete") && !confirm()) return;
        print(context.getBean(CliCatalog.class).run(area + "." + action, owner, id, name, target));
    }
}
