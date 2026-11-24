package com.memorypalace.api.cli;

import com.memorypalace.api.upload.ImageUploadService;
import java.io.*;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationContext;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CliMenuTests {
    ApplicationContext context = mock(ApplicationContext.class);
    ImageUploadService uploads = mock(ImageUploadService.class);
    ByteArrayOutputStream messages = new ByteArrayOutputStream();
    CliMenu menu(String input) {
        when(context.getBean(ImageUploadService.class)).thenReturn(uploads);
        return new CliMenu(new ImagePipelineCli.CliInput(null, new StringReader(input), new PrintStream(messages)), "owner@example.com", context);
    }
    @Test void listsImagesForLoggedInAccount() throws Exception {
        when(uploads.list("owner@example.com")).thenReturn(List.of());
        var menu = menu(""); menu.show(); menu.select("2");
        verify(uploads).list("owner@example.com");
        assertTrue(messages.toString().contains("No uploaded images"));
        assertTrue(messages.toString().contains("Upload image and categorise"));
    }
    @Test void deleteRequiresConfirmation() throws Exception {
        menu("image-id\nno\n").select("7");
        verifyNoInteractions(uploads);
        menu("image-id\nyes\n").select("7");
        verify(uploads).delete("owner@example.com", "image-id");
    }
    @Test void fileMenuPassesAccountAndValidatedInputs() throws Exception {
        var catalog = mock(CliCatalog.class);
        when(context.getBean(CliCatalog.class)).thenReturn(catalog);
        menu("4\n12\nNew name\n").select("8");
        verify(catalog).run("files.rename", "owner@example.com", 12L, "New name", null);
    }
    @Test void rejectsInvalidNamesBeforeServiceMutation() {
        assertThrows(IllegalArgumentException.class, () -> CliCatalog.name("  ", 100));
        assertThrows(IllegalArgumentException.class, () -> CliCatalog.name("x".repeat(101), 100));
        assertEquals("Name", CliCatalog.name(" Name ", 100));
    }
}
