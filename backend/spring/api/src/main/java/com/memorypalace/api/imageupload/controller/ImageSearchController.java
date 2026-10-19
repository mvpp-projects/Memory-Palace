package com.memorypalace.api.imageupload.controller;

import com.memorypalace.api.imageupload.service.ImageSearchService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/uploads/search")
public class ImageSearchController {
    private final ImageSearchService search;
    public ImageSearchController(ImageSearchService search) { this.search = search; }
    @GetMapping
    public ImageSearchService.Results search(Authentication auth, @RequestParam String q,
                                              @RequestParam(defaultValue = "20") int limit,
                                              @RequestParam(defaultValue = "0.3") double minScore) {
        return search.search(auth.getName(), q, limit, minScore);
    }
}
