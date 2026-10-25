package com.memorypalace.api.upload;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.*;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;

class LocalImageStorageTests {
    @TempDir Path root;
    byte[] png(int width, int height) throws Exception {
        var image = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        image.setRGB(0, 0, 0x00ffffff);
        var output = new ByteArrayOutputStream();
        ImageIO.write(image, "PNG", output);
        return output.toByteArray();
    }
    @Test void savesOriginalAndAspectPreservingThumbnail() throws Exception {
        var storage = new LocalImageStorage(root.toString());
        byte[] bytes = png(1200, 600);
        var result = storage.save(new MockMultipartFile("file", "../../example.png", "image/png", bytes), "image/png", bytes.length);
        assertArrayEquals(bytes, storage.read(result.key(), false).getContentAsByteArray());
        var thumb = ImageIO.read(storage.read(result.key(), true).getFile());
        assertEquals(480, thumb.getWidth()); assertEquals(240, thumb.getHeight());
        assertEquals(0, (thumb.getRGB(0, 0) >>> 24));
        storage.delete(result.key());
        assertFalse(Files.exists(root.resolve(result.key())));
    }
    @Test void smallImagesAreNotEnlarged() throws Exception {
        var storage = new LocalImageStorage(root.toString());
        byte[] bytes = png(20, 10);
        var saved = storage.save(new MockMultipartFile("file", bytes), "image/png", bytes.length);
        assertEquals(20, ImageIO.read(storage.read(saved.key(), true).getFile()).getWidth());
    }
    @Test void rejectsSpoofedTypeAndCleansPartialFiles() throws Exception {
        var storage = new LocalImageStorage(root.toString());
        byte[] bytes = png(20, 10);
        assertThrows(ResponseStatusException.class, () -> storage.save(new MockMultipartFile("file", bytes), "image/jpeg", bytes.length));
        try (var entries = Files.list(root)) { assertEquals(0, entries.count()); }
    }
    @Test void rejectsNonImagesAndMismatchedSizes() throws Exception {
        var storage = new LocalImageStorage(root.toString());
        byte[] bytes = "not an image".getBytes();
        assertThrows(ResponseStatusException.class, () -> storage.save(new MockMultipartFile("file", bytes), "image/png", bytes.length));
        assertThrows(ResponseStatusException.class, () -> storage.save(new MockMultipartFile("file", bytes), "image/png", bytes.length + 1));
        assertThrows(IllegalArgumentException.class, () -> storage.read("../outside", false));
    }
}
