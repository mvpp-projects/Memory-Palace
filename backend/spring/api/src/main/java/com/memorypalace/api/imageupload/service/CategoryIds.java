package com.memorypalace.api.imageupload.service;

/** Valid saved categories; all/auto are UI and API commands, not category IDs. */
public final class CategoryIds {
    private CategoryIds() {}

    public static boolean isValid(String id) {
        return id != null && !id.isBlank() && id.equals(id.strip())
            && id.codePointCount(0, id.length()) <= 32
            && !id.equalsIgnoreCase("all") && !id.equalsIgnoreCase("auto")
            && id.codePoints().noneMatch(Character::isISOControl);
    }
}
