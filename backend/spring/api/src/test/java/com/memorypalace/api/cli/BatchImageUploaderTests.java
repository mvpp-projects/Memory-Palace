package com.memorypalace.api.cli;

import java.nio.file.*;
import java.io.IOException;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import static org.junit.jupiter.api.Assertions.*;

class BatchImageUploaderTests {
    @TempDir Path directory;
    @Test void usesThreeConcurrentWorkersAndIsolatesFailures() throws Exception {
        var firstThree = new CountDownLatch(3);
        var active = new AtomicInteger();
        var peak = new AtomicInteger();
        var seen = ConcurrentHashMap.<Path>newKeySet();
        var names = ConcurrentHashMap.<String>newKeySet();
        var progress = new ArrayList<String>();
        var paths = java.util.stream.IntStream.range(0, 9).mapToObj(i -> Path.of(i + ".jpg")).toList();
        var result = BatchImageUploader.run(paths, path -> {
            assertTrue(seen.add(path), "Each path must be attempted exactly once");
            names.add(Thread.currentThread().getName());
            int current = active.incrementAndGet(); peak.accumulateAndGet(current, Math::max);
            try {
                firstThree.countDown();
                if (!firstThree.await(5, TimeUnit.SECONDS)) throw new IOException("Workers did not overlap");
                if (path.toString().equals("3.jpg")) throw new IOException("Invalid image");
                return "id-" + path;
            } finally { active.decrementAndGet(); }
        }, progress::add);
        assertEquals(3, peak.get());
        assertEquals(3, names.size());
        assertTrue(names.stream().allMatch(name -> name.startsWith("upload-worker-")));
        assertEquals(9, seen.size());
        assertEquals(8, result.succeeded());
        assertEquals(1, result.failed());
        assertEquals("Invalid image", result.items().stream().filter(i -> !i.saved()).findFirst().orElseThrow().error());
        assertTrue(progress.getLast().contains("9/9 finished | 8 saved | 1 failed"));
    }
    @Test void discoveryOnlyIncludesTopLevelImageFiles() throws Exception {
        Files.writeString(directory.resolve("a.JPG"), "test");
        Files.writeString(directory.resolve("b.jpeg"), "test");
        Files.writeString(directory.resolve("c.png"), "test");
        Files.writeString(directory.resolve("notes.txt"), "test");
        var child = Files.createDirectory(directory.resolve("nested"));
        Files.writeString(child.resolve("d.jpg"), "test");
        assertEquals(3, BatchImageUploader.discover(directory).size());
        assertThrows(IOException.class, () -> BatchImageUploader.discover(directory.resolve("missing")));
    }
    @Test void emptyBatchDoesNotStartWork() throws Exception {
        var result = BatchImageUploader.run(List.of(), path -> { fail("No upload expected"); return null; }, message -> fail("No progress expected"));
        assertTrue(result.items().isEmpty());
        assertEquals(0, result.succeeded());
    }
}
