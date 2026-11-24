package com.memorypalace.api.cli;

import java.io.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class CliInputTests {
    @Test void fallbackReadsLoginAndCommandsFromOneStream() throws Exception {
        var messages = new ByteArrayOutputStream();
        var input = new ImagePipelineCli.CliInput(null,
            new StringReader("owner@example.com\nsecret\nstatus --id=123\nlogout\n"), new PrintStream(messages));
        assertEquals("owner@example.com", input.readLine("Email: "));
        assertArrayEquals("secret".toCharArray(), input.readPassword("Password: "));
        assertEquals("status --id=123", input.readLine("memorypalace> "));
        assertEquals("logout", input.readLine("memorypalace> "));
        assertNull(input.readLine("memorypalace> "));
        assertTrue(messages.toString().contains("visible"));
        assertFalse(messages.toString().contains("secret"));
    }
    @Test void eofCancelsPasswordInput() throws Exception {
        var input = new ImagePipelineCli.CliInput(null, new StringReader(""), System.err);
        assertNull(input.readPassword("Password: "));
    }
}
