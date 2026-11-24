package com.memorypalace.api.cli;

import java.nio.file.*;
import java.awt.image.BufferedImage;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import static org.junit.jupiter.api.Assertions.*;

class ImagePipelineCliTests {
    @TempDir Path directory;
    @Test void loginAndQuotedSessionCommands() {
        assertEquals("login", ImagePipelineCli.parse(new String[]{"login"}).command());
        assertEquals("a@example.com", ImagePipelineCli.parse(new String[]{"login", "--email=a@example.com"}).values().get("email"));
        assertThrows(IllegalArgumentException.class, () -> ImagePipelineCli.parse(new String[]{"login", "--password=secret"}));
        assertEquals(java.util.List.of("analyze", "--image=C:\\my photos\\test.jpeg"),
            ImagePipelineCli.splitCommand("analyze --image=\"C:\\my photos\\test.jpeg\""));
        assertThrows(IllegalArgumentException.class, () -> ImagePipelineCli.splitCommand("analyze --image=\"unfinished"));
    }
    @Test void parsesPathsWithSpacesAndRejectsInvalidArguments() {
        var parsed = ImagePipelineCli.parse(new String[]{"analyze", "--image=C:/my photos/photo.jpg", "--owner=a@example.com", "--defer"});
        assertEquals("C:/my photos/photo.jpg", parsed.required("image"));
        assertEquals("true", parsed.values().get("defer"));
        assertThrows(IllegalArgumentException.class, () -> ImagePipelineCli.parse(new String[]{"analyze", "--image=x"}));
        assertThrows(IllegalArgumentException.class, () -> ImagePipelineCli.parse(new String[]{"status", "--id=1", "--owner=a", "--defer"}));
        assertThrows(IllegalArgumentException.class, () -> ImagePipelineCli.parse(new String[]{"status", "--id=1", "--owner=a", "--owner=b"}));
    }
    @Test void localImageAdapterDetectsContentWithoutExtension() throws Exception {
        var path = directory.resolve("original");
        ImageIO.write(new BufferedImage(10, 10, BufferedImage.TYPE_INT_RGB), "PNG", path.toFile());
        var file = new ImagePipelineCli.LocalFile(path);
        assertEquals("image/png", file.getContentType());
        assertEquals(Files.size(path), file.getSize());
        try (var input = file.getInputStream()) { assertArrayEquals(Files.readAllBytes(path), input.readAllBytes()); }
    }
}
