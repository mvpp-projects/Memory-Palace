package com.memorypalace.api.cli;

import com.memorypalace.api.imageupload.service.ImageUploadService;
import java.io.IOException;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;

/** Three platform threads upload independently; no inference runs in this pool. */
public final class BatchImageUploader {
    public record Item(Path path, String uploadId, boolean saved, String error) {}
    public record Summary(List<Item> items, int succeeded, int failed) {}
    @FunctionalInterface interface Upload { String save(Path path) throws Exception; }

    public static List<Path> discover(Path directory) throws IOException {
        if (!Files.isDirectory(directory)) throw new IOException("Choose an existing directory");
        try (var entries = Files.list(directory)) {
            return entries.filter(path -> Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS))
                .filter(path -> path.getFileName().toString().toLowerCase(Locale.ROOT).matches(".*\\.(jpg|jpeg|png)$"))
                .sorted().toList();
        }
    }
    public static Summary upload(List<Path> paths, String owner, String category, ImageUploadService service,
                                 Consumer<String> progress) throws InterruptedException {
        return run(paths, path -> {
            var file = new ImagePipelineCli.LocalFile(path);
            var initiated = service.initiate(owner, file.getOriginalFilename(), file.getContentType(), file.getSize(), category);
            try {
                service.complete(owner, initiated.id(), file);
                return initiated.id();
            } catch (Exception e) {
                throw new UploadFailure(initiated.id(), e);
            }
        }, progress);
    }
    private static final class UploadFailure extends Exception {
        final String id;
        UploadFailure(String id, Exception cause) { super(cause.getMessage(), cause); this.id = id; }
    }
    static Summary run(List<Path> input, Upload upload, Consumer<String> progress) throws InterruptedException {
        var paths = List.copyOf(input);
        if (paths.isEmpty()) return new Summary(List.of(), 0, 0);
        var next = new AtomicInteger();
        var completed = new AtomicInteger();
        var failed = new AtomicInteger();
        var threadNumber = new AtomicInteger();
        var results = new ConcurrentLinkedQueue<Item>();
        Object outputLock = new Object();
        // Only three long-lived tasks are submitted, so queue size does not grow with folder size.
        var executor = Executors.newFixedThreadPool(3, task -> {
            var thread = new Thread(task, "upload-worker-" + threadNumber.incrementAndGet());
            thread.setDaemon(false);
            return thread;
        });
        var futures = new ArrayList<Future<?>>();
        boolean finished = false;
        try {
            for (int worker = 0; worker < Math.min(3, paths.size()); worker++) {
                futures.add(executor.submit(() -> {
                    int index;
                    while (!Thread.currentThread().isInterrupted() && (index = next.getAndIncrement()) < paths.size()) {
                        Path path = paths.get(index);
                        String label = "[" + Thread.currentThread().getName() + "] " + path.getFileName();
                        synchronized (outputLock) { progress.accept(label + " — upload starting"); }
                        Item item;
                        try { item = new Item(path, upload.save(path), true, null); }
                        catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new CompletionException(e); }
                        catch (Exception e) { item = new Item(path, e instanceof UploadFailure failure ? failure.id : null, false, e.getMessage()); }
                        results.add(item);
                        synchronized (outputLock) {
                            if (!item.saved()) failed.incrementAndGet();
                            int done = completed.incrementAndGet();
                            progress.accept(label + (item.saved() ? " — saved; analysis queued" : " — FAILED: " + item.error())
                                + (item.uploadId() == null ? "" : " | Upload ID: " + item.uploadId()));
                            progress.accept("Progress: " + done + "/" + paths.size() + " finished | "
                                + (done - failed.get()) + " saved | " + failed.get() + " failed");
                        }
                    }
                }));
            }
            for (var future : futures) future.get();
            finished = true;
        } catch (ExecutionException e) {
            throw new IllegalStateException("Batch worker failed", e.getCause());
        } finally {
            if (finished) executor.shutdown();
            else { futures.forEach(future -> future.cancel(true)); executor.shutdownNow(); }
            if (!executor.awaitTermination(30, TimeUnit.SECONDS))
                progress.accept("Some uploads are still stopping; check the image list before retrying.");
        }
        var ordered = results.stream().sorted(Comparator.comparing(item -> item.path().toString())).toList();
        return new Summary(ordered, completed.get() - failed.get(), failed.get());
    }
}
