package com.memorypalace.api.cli;

import java.io.EOFException;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.Map;

import org.springframework.context.ApplicationContext;

import com.memorypalace.api.imageupload.service.ImageAnalysisJobs;
import com.memorypalace.api.imageupload.service.ImageAnalysisProcessor;
import com.memorypalace.api.imageupload.service.ImageUploadService;
import com.memorypalace.api.user.dto.UserDtos;
import com.memorypalace.api.user.repository.UserAccountRepository;

import tools.jackson.databind.ObjectMapper;

final class CliMenu {
    private final ImagePipelineCli.CliInput io;
    private final String owner;
    private final ApplicationContext context;
    private final ObjectMapper json = new ObjectMapper();

    CliMenu(ImagePipelineCli.CliInput io, String owner, ApplicationContext context) {
        this.io = io;
        this.owner = owner;
        this.context = context;
    }

    void show() {
        io.printf("""

            MEMORY PALACE | CLI
            ============================================================
            IMAGE LIBRARY
              1  Upload image and categorise
              2  List uploaded images
              3  View analysis and category
              4  Retry image analysis
              5  Export analysis as JSON
              6  Save original or thumbnail
              7  Delete uploaded image
             10  Semantic image search

            ACCOUNT AND BATCH TOOLS
              8  View account
              9  Batch upload a folder (3 workers, live progress)
              0  Logout and exit
            ------------------------------------------------------------
            Enter a number, or type 'menu', 'help', or 'logout'.
            Commands call backend services directly; no HTTP server is needed.
            """);
    }

    void select(String selection) throws IOException {
        var uploads = context.getBean(ImageUploadService.class);
        switch (selection) {
            case "1" -> uploadImage();
            case "2" -> listImages(uploads);
            case "3" -> showAnalysis();
            case "4" -> retryAnalysis();
            case "5" -> exportAnalysis(uploads);
            case "6" -> saveImage(uploads);
            case "7" -> deleteImage(uploads);
            case "8" -> showAccount();
            case "9" -> batch(uploads);
            case "10" -> searchImages();
            default -> io.printf("Unknown menu choice.%n");
        }
    }

    private void searchImages() throws IOException {
        var result = context.getBean(com.memorypalace.api.imageupload.service.ImageSearchService.class)
                .search(owner, required("Describe the image: "), 20);
        io.printf("%d semantic matches, showing %d.%n", result.totalMatches(), result.results().size());
        for (var hit : result.results()) {
            io.printf("Upload ID: %s | %s | score=%.3f | category=%s%n  %s%n",
                    hit.id(), hit.title(), hit.score(), hit.categoryId(), hit.snippet());
        }
    }

    private void uploadImage() throws IOException {
        String path = unquotePath(required("Image path: "));
        String category = ask("Category from your library [auto]: ");
        if (category.isBlank()) {
            category = "auto";
        }
        var values = new java.util.HashMap<String, String>();
        values.put("image", path);
        values.put("category", category);
        if (deferAnalysis()) {
            values.put("defer", "true");
        }
        ImagePipelineCli.execute(
                new ImagePipelineCli.Options("analyze", values),
                owner,
                context,
                false);
    }

    private void listImages(ImageUploadService uploads) {
        var rows = uploads.list(owner);
        if (rows.isEmpty()) {
            io.printf("No uploaded images yet.%n");
        }
        for (var row : rows) {
            io.printf(
                    "Upload ID: %s | %s | category=%s | analysis=%s%n",
                    row.id(),
                    row.title(),
                    row.categoryId(),
                    row.analysisStatus());
        }
    }

    private void showAnalysis() throws IOException {
        executeUploadCommand("status");
    }

    private void retryAnalysis() throws IOException {
        executeUploadCommand("process");
    }

    private void executeUploadCommand(String command) throws IOException {
        ImagePipelineCli.execute(
                new ImagePipelineCli.Options(command, Map.of("id", required("Upload ID: "))),
                owner,
                context);
    }

    private void exportAnalysis(ImageUploadService uploads) throws IOException {
        var analysis = uploads.analysis(owner, required("Upload ID: "));
        Path destination = Path.of(required("New JSON file path: "));
        Files.writeString(
                destination,
                json.writerWithDefaultPrettyPrinter().writeValueAsString(analysis),
                StandardOpenOption.CREATE_NEW);
        io.printf("Analysis exported to %s%n", destination.toAbsolutePath());
    }

    private void saveImage(ImageUploadService uploads) throws IOException {
        String id = required("Upload ID: ");
        String variant = ask("Variant [original/thumbnail]: ");
        if (!variant.equals("original") && !variant.equals("thumbnail")) {
            throw new IllegalArgumentException("Choose original or thumbnail");
        }

        Path destination = Path.of(required("New destination file path: "));
        try (var input = uploads.content(owner, id, variant.equals("thumbnail")).getInputStream()) {
            Files.copy(input, destination);
        }
        io.printf("Saved %s%n", destination.toAbsolutePath());
    }

    private void deleteImage(ImageUploadService uploads) throws IOException {
        String id = required("Upload ID: ");
        if (confirm()) {
            uploads.delete(owner, id);
            io.printf("Image moved to trash.%n");
        }
    }

    private void showAccount() throws IOException {
        var account = context.getBean(UserAccountRepository.class)
                .findByEmailIgnoreCase(owner)
                .map(UserDtos.UserResponse::from)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        print(account);
    }

    private void batch(ImageUploadService uploads) throws IOException {
        String directory = unquotePath(required("Folder containing JPEG/PNG images: "));
        var paths = BatchImageUploader.discover(Path.of(directory));
        if (paths.isEmpty()) {
            io.printf("No JPEG/PNG files found in that folder (subfolders are not scanned).%n");
            return;
        }

        boolean defer = deferAnalysis();
        io.printf("Found %d images. Uploading as %s with 3 platform threads; category=auto.%n", paths.size(), owner);
        BatchImageUploader.Summary summary;
        try {
            summary = BatchImageUploader.upload(
                    paths,
                    owner,
                    "auto",
                    uploads,
                    message -> io.printf("%s%n", message));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException("Batch interrupted; inspect saved uploads before retrying", e);
        }

        io.printf("Batch upload finished: %d saved, %d failed.%n", summary.succeeded(), summary.failed());
        if (summary.succeeded() == 0) {
            return;
        }
        if (defer) {
            io.printf("Analysis remains queued. Use menu 4 or an enabled Spring web worker to process it.%n");
            return;
        }

        int index = 0;
        var jobs = context.getBean(ImageAnalysisJobs.class);
        var processor = context.getBean(ImageAnalysisProcessor.class);
        for (var item : summary.items()) {
            if (item.saved()) {
                processBatchItem(item, ++index, summary.succeeded(), jobs, processor, uploads);
            }
        }
    }

    private void processBatchItem(
            BatchImageUploader.Item item,
            int index,
            int total,
            ImageAnalysisJobs jobs,
            ImageAnalysisProcessor processor,
            ImageUploadService uploads) {
        io.printf(
                "Analysis %d/%d: %s | Upload ID: %s%n",
                index,
                total,
                item.path().getFileName(),
                item.uploadId());
        try {
            processor.process(jobs.claimOwned(item.uploadId(), owner));
            var result = uploads.get(owner, item.uploadId());
            io.printf(
                    "Upload ID: %s | category=%s | analysis=%s%n",
                    result.id(),
                    result.categoryId(),
                    result.analysisStatus());
        } catch (Exception e) {
            io.printf("Analysis could not finish for %s: %s%n", item.uploadId(), e.getMessage());
        }
    }

    private boolean deferAnalysis() throws IOException {
        while (true) {
            String option = ask("Analysis [Enter to run now, --defer to queue for later]: ");
            if (option.isEmpty()) return false;
            if (option.equals("--defer")) return true;
            io.printf("Press Enter or type --defer.%n");
        }
    }

    private String ask(String prompt) throws IOException {
        String value = io.readLine(prompt);
        if (value == null) {
            throw new EOFException("Input closed");
        }
        return value.trim();
    }

    private String required(String prompt) throws IOException {
        String value = ask(prompt);
        if (value.isBlank()) {
            throw new IllegalArgumentException("A value is required");
        }
        return value;
    }

    private boolean confirm() throws IOException {
        return ask("Confirm deletion (yes/no): ").equalsIgnoreCase("yes");
    }

    private String unquotePath(String path) {
        if (path.startsWith("\"") && path.endsWith("\"")) {
            return path.substring(1, path.length() - 1);
        }
        return path;
    }

    private void print(Object value) {
        io.printf("%s%n", json.writerWithDefaultPrettyPrinter().writeValueAsString(value));
    }
}
