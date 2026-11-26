package com.memorypalace.api.imageupload.component;

import java.io.IOException;
import org.springframework.core.io.Resource;
import org.springframework.web.multipart.MultipartFile;

public interface ImageStorage {
    record StoredImage(String key, String mediaType, long size) {}
    StoredImage save(MultipartFile file, String expectedType, long expectedSize) throws IOException;
    Resource read(String key, boolean thumbnail) throws IOException;
    void delete(String key) throws IOException;
}
