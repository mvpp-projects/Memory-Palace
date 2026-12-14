package com.memorypalace.api.imageupload.component;

import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Component
public class LocalImageStorage implements ImageStorage {
    public static final long MAX_BYTES = 20L * 1024 * 1024;

    private final Path root;

    public LocalImageStorage(@Value("${storage.root:./data/images}") String root) throws IOException {
        this.root = Path.of(root).toAbsolutePath().normalize();
        Files.createDirectories(this.root);
    }

    private Path directory(String key) {
        if (key == null
            || !key.matches("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")) {
            throw new IllegalArgumentException("Invalid storage key");
        }
        return root.resolve(key);
    }

    @Override
    public StoredImage save(MultipartFile file, String expectedType, long expectedSize) throws IOException {
        if (file.isEmpty() || file.getSize() > MAX_BYTES || file.getSize() != expectedSize) {
            throw invalid("File size does not match the upload request or exceeds 20 MB.");
        }

        String key = UUID.randomUUID().toString();
        Path dir = directory(key);
        Files.createDirectory(dir);
        boolean complete = false;

        try {
            Path original = dir.resolve("original");
            try (
                var input = file.getInputStream();
                var output = Files.newOutputStream(original)
            ) {
                byte[] buffer = new byte[8192];
                long total = 0;
                int count;

                while ((count = input.read(buffer)) != -1) {
                    total += count;
                    if (total > MAX_BYTES || total > expectedSize) {
                        throw invalid("Image exceeds the allowed size.");
                    }
                    output.write(buffer, 0, count);
                }
                if (total != expectedSize) {
                    throw invalid("Incomplete image upload.");
                }
            }

            try (var stream = ImageIO.createImageInputStream(original.toFile())) {
                var readers = ImageIO.getImageReaders(stream);
                if (!readers.hasNext()) {
                    throw invalid("This file is not a supported image.");
                }

                var reader = readers.next();
                try {
                    reader.setInput(stream, true, true);
                    String format = reader.getFormatName();
                    String type = format.equalsIgnoreCase("JPEG")
                        ? "image/jpeg"
                        : format.equalsIgnoreCase("PNG")
                            ? "image/png"
                            : "";
                    if (type.isEmpty() || !type.equals(expectedType)) {
                        throw invalid("Image content must match its JPEG or PNG type.");
                    }

                    int width = reader.getWidth(0);
                    int height = reader.getHeight(0);
                    if (width <= 0 || height <= 0 || (long) width * height > 25_000_000L) {
                        throw invalid("Images must contain at most 25 million pixels.");
                    }

                    BufferedImage source = reader.read(0);
                    double scale = Math.min(1.0, 480.0 / Math.max(width, height));
                    BufferedImage thumb = new BufferedImage(
                        Math.max(1, (int) Math.round(width * scale)),
                        Math.max(1, (int) Math.round(height * scale)),
                        BufferedImage.TYPE_INT_ARGB
                    );
                    var graphics = thumb.createGraphics();
                    try {
                        graphics.setRenderingHint(
                            RenderingHints.KEY_INTERPOLATION,
                            RenderingHints.VALUE_INTERPOLATION_BICUBIC
                        );
                        graphics.drawImage(source, 0, 0, thumb.getWidth(), thumb.getHeight(), null);
                    } finally {
                        graphics.dispose();
                        source.flush();
                    }

                    try {
                        if (!ImageIO.write(thumb, "PNG", dir.resolve("thumbnail.png").toFile())) {
                            throw new IOException("PNG encoder unavailable");
                        }
                    } finally {
                        thumb.flush();
                    }

                    complete = true;
                    return new StoredImage(key, type, file.getSize());
                } catch (javax.imageio.IIOException e) {
                    throw invalid("The image is damaged or cannot be decoded.");
                } finally {
                    reader.dispose();
                }
            }
        } finally {
            if (!complete) {
                delete(key);
            }
        }
    }

    @Override
    public Resource read(String key, boolean thumbnail) {
        Path path = directory(key).resolve(thumbnail ? "thumbnail.png" : "original");
        if (!Files.isRegularFile(path)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Image not found");
        }
        return new FileSystemResource(path);
    }

    @Override
    public void delete(String key) throws IOException {
        Path dir = directory(key);
        Files.deleteIfExists(dir.resolve("thumbnail.png"));
        Files.deleteIfExists(dir.resolve("original"));
        Files.deleteIfExists(dir);
    }

    private static ResponseStatusException invalid(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
