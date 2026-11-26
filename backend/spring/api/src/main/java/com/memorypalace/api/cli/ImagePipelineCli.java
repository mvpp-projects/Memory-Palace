package com.memorypalace.api.cli;

import com.memorypalace.api.imageupload.service.ImageAnalysisJobs;
import com.memorypalace.api.imageupload.service.ImageAnalysisProcessor;
import com.memorypalace.api.imageupload.service.ImageUploadService;
import com.memorypalace.api.imageupload.component.LocalImageStorage;
import com.memorypalace.api.imageupload.component.PythonImageAnalyzer;
import java.io.BufferedReader;
import java.io.Console;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.io.Reader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import javax.imageio.ImageIO;
import org.springframework.boot.Banner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.ObjectMapper;

/** Local CLI with password-authenticated, in-memory user sessions. */
public final class ImagePipelineCli {
    public static final String HELP = """
        Usage:
          java -jar target/api-0.0.1-SNAPSHOT.jar cli <command> [options]

        Commands:
          login [--email=EMAIL]
              Start an interactive session; enter logout, exit, or 0 to quit.
          analyze --image=PATH --owner=EMAIL [--category=CATEGORY] [--defer]
              Upload an image and analyze it. The category defaults to auto.
          process --id=UPLOAD_ID --owner=EMAIL
              Retry or process analysis for an uploaded image.
          status --id=UPLOAD_ID --owner=EMAIL
              Show the saved analysis result for an uploaded image.

        Options:
          --email=EMAIL       Account email for login.
          --owner=EMAIL       Existing account that owns the upload.
          --image=PATH        Local JPEG or PNG image to upload.
          --category=VALUE    Category to save; defaults to auto.
          --defer             Save and queue analysis without calling Python now.
          --id=UPLOAD_ID      ID of an existing upload.

        Requirements:
          MySQL must be configured and the owner account must already exist.
          Analysis requires the local Python image-pipeline API.
          Passwords are prompted for, never accepted as command-line arguments.
          Without a Java console, password input is visible while typing.
          Direct commands also prompt for login; omit --owner inside a login session.
          This CLI calls backend services directly and does not start the web server.

        Output and exit codes:
          JSON results are written to stdout; diagnostics are written to stderr.
          0  Command succeeded, status was displayed, or analysis was deferred.
          1  Runtime failure or analysis did not complete.
          2  Invalid command or arguments.
        """;

    @Configuration(proxyBeanMethods=false)
    @ConditionalOnProperty(name="backend.cli", havingValue="true")
    @EnableAutoConfiguration
    @EntityScan("com.memorypalace.api")
    @EnableJpaRepositories("com.memorypalace.api")
    @Import({
        ImageUploadService.class,
        LocalImageStorage.class,
        ImageAnalysisJobs.class,
        PythonImageAnalyzer.class,
        ImageAnalysisProcessor.class,
        CliLogin.class
    })
    public static class CliConfiguration {}

    public record Options(String command, Map<String, String> values) {
        public String required(String key) {
            String value = values.get(key);
            if (value == null || value.isBlank()) {
                throw new IllegalArgumentException("Missing --" + key);
            }
            return value;
        }
    }

    public static Options parse(String[] args) {
        if (args.length == 0 || !Set.of("login", "analyze", "process", "status").contains(args[0])) {
            throw new IllegalArgumentException("Choose login, analyze, process, or status");
        }

        var values = new HashMap<String, String>();
        Set<String> allowed = switch (args[0]) {
            case "login" -> Set.of("email");
            case "analyze" -> Set.of("image", "owner", "category", "defer");
            default -> Set.of("id", "owner");
        };

        for (int i = 1; i < args.length; i++) {
            String[] pair = args[i].split("=", 2);
            if (!pair[0].startsWith("--")) {
                throw new IllegalArgumentException("Use --name=value options");
            }

            String key = pair[0].substring(2);
            boolean flag = key.equals("defer");
            if (!allowed.contains(key)
                || values.containsKey(key)
                || (flag ? pair.length != 1 : pair.length != 2)) {
                throw new IllegalArgumentException("Invalid or repeated option: " + pair[0]);
            }

            values.put(key, pair.length == 2 ? pair[1] : "true");
        }

        var options = new Options(args[0], values);
        if (!args[0].equals("login")) {
            options.required("owner");
            options.required(args[0].equals("analyze") ? "image" : "id");
        }
        return options;
    }
    public static int run(String[] args) {
        if (args.length == 0 || args[0].equals("--help")) {
            System.out.print(HELP);
            return 0;
        }

        Options options;
        try {
            options = parse(args);
        } catch (IllegalArgumentException e) {
            System.err.println(e.getMessage());
            System.err.print(HELP);
            return 2;
        }

        var console = new CliInput(System.console(), new InputStreamReader(System.in), System.err);
        var app = new SpringApplication(CliConfiguration.class);
        app.setWebApplicationType(WebApplicationType.NONE);
        app.setBannerMode(Banner.Mode.OFF);
        app.setDefaultProperties(Map.of(
            "backend.cli", "true",
            "logging.config", "classpath:logback-cli.xml"
        ));

        try (var context = app.run()) {
            String email = options.command().equals("login")
                ? options.values().get("email")
                : options.required("owner");
            if (email == null) {
                email = console.readLine("Email: ");
            }

            String owner = context.getBean(CliLogin.class)
                .authenticate(email, console.readPassword("Password: "));
            if (!options.command().equals("login")) {
                return execute(options, owner, context);
            }

            console.printf("Logged in as %s.%n", owner);
            var menu = new CliMenu(console, owner, context);
            menu.show();

            while (true) {
                String line = console.readLine("memorypalace> ");
                if (line == null || Set.of("logout", "exit").contains(line.trim())) {
                    return 0;
                }
                if (line.isBlank()) {
                    continue;
                }
                if (line.trim().equals("0")) {
                    return 0;
                }
                if (line.trim().equals("menu")) {
                    menu.show();
                    continue;
                }
                if (line.trim().equals("help")) {
                    console.printf("%s", HELP);
                    continue;
                }

                try {
                    if (line.trim().matches("\\d+")) {
                        menu.select(line.trim());
                        menu.show();
                        continue;
                    }

                    var tokens = new ArrayList<>(splitCommand(line));
                    if (tokens.isEmpty() || tokens.getFirst().equals("login")) {
                        throw new IllegalArgumentException("Log out before switching accounts");
                    }
                    if (tokens.stream().anyMatch(t -> t.startsWith("--owner"))) {
                        throw new IllegalArgumentException(
                            "Commands use the logged-in account; omit --owner"
                        );
                    }

                    tokens.add("--owner=" + owner);
                    execute(parse(tokens.toArray(String[]::new)), owner, context);
                } catch (Exception e) {
                    console.printf("Command failed: %s%n", e.getMessage());
                }
            }
        } catch (Exception e) {
            System.err.println("Pipeline failed: " + e.getMessage());
            return 1;
        }
    }

    static final class CliInput {
        private final Console console;
        private final BufferedReader input;
        private final PrintStream output;

        CliInput(Console console, Reader input, PrintStream output) {
            this.console = console;
            this.input = new BufferedReader(input);
            this.output = output;
        }

        String readLine(String prompt) throws IOException {
            if (console != null) {
                return console.readLine("%s", prompt);
            }

            output.print(prompt);
            output.flush();
            return input.readLine();
        }

        char[] readPassword(String prompt) throws IOException {
            if (console != null) {
                return console.readPassword("%s", prompt);
            }

            output.println("Password input is visible in this terminal.");
            String value = readLine(prompt);
            return value == null ? null : value.toCharArray();
        }

        void printf(String format, Object... args) {
            output.printf(format, args);
            output.flush();
        }
    }

    static List<String> splitCommand(String line) {
        var tokens = new ArrayList<String>();
        var word = new StringBuilder();
        char quote = 0;

        for (char c : line.toCharArray()) {
            if (quote != 0) {
                if (c == quote) {
                    quote = 0;
                } else {
                    word.append(c);
                }
            } else if (c == '\'' || c == '"') {
                quote = c;
            } else if (Character.isWhitespace(c)) {
                if (!word.isEmpty()) {
                    tokens.add(word.toString());
                    word.setLength(0);
                }
            } else {
                word.append(c);
            }
        }

        if (quote != 0) {
            throw new IllegalArgumentException("Unclosed quote");
        }
        if (!word.isEmpty()) {
            tokens.add(word.toString());
        }

        return tokens;
    }

    static int execute(
        Options options,
        String owner,
        org.springframework.context.ApplicationContext context
    ) throws IOException {
        return execute(options, owner, context, true);
    }
    static int execute(
        Options options,
        String owner,
        org.springframework.context.ApplicationContext context,
        boolean printJson
    ) throws IOException {
        var service = context.getBean(ImageUploadService.class);
        var jobs = context.getBean(ImageAnalysisJobs.class);
        var processor = context.getBean(ImageAnalysisProcessor.class);
        String id;

        if (options.command().equals("analyze")) {
            System.err.println("[1/4] Validating local image...");
            var file = new LocalFile(Path.of(options.required("image")));
            System.err.println("[2/4] Upload starting: " + file.getOriginalFilename());
            var initiated = service.initiate(
                owner,
                file.getOriginalFilename(),
                file.getContentType(),
                file.getSize(),
                options.values().getOrDefault("category", "auto")
            );
            id = initiated.id();
            service.complete(owner, id, file);
            System.err.println("Upload saved. Upload ID: " + id);

            if (!options.values().containsKey("defer")) {
                System.err.println(
                    "[3/4] Python analysis and categorisation running; "
                        + "first request may load models..."
                );
                processor.process(jobs.claimOwned(id, owner));
            } else {
                System.err.println("[3/4] Analysis queued (deferred).");
            }
        } else {
            id = options.required("id");
            if (options.command().equals("process")) {
                System.err.println("Retrying analysis for " + id + "...");
                service.retryAnalysis(owner, id);
                processor.process(jobs.claimOwned(id, owner));
            }
        }

        var analysis = service.analysis(owner, id);
        var upload = service.get(owner, id);
        System.err.printf("Upload ID: %s%n", id);
        System.err.printf(
            "[4/4] Analysis: %s | Saved category: %s | Suggested category: %s%n",
            analysis.status(),
            upload.categoryId(),
            analysis.suggestedCategoryId() == null ? "none" : analysis.suggestedCategoryId()
        );
        if (analysis.error() != null) {
            System.err.println("Analysis error: " + analysis.error());
        }
        if (printJson) {
            System.out.println(
                new ObjectMapper().writeValueAsString(Map.of(
                    "uploadId", id,
                    "categoryId", upload.categoryId(),
                    "autoCategory", upload.autoCategory(),
                    "analysis", analysis
                ))
            );
        }

        return options.command().equals("status")
            || options.values().containsKey("defer")
            || analysis.status().equals("complete")
                ? 0
                : 1;
    }

    static final class LocalFile implements MultipartFile {
        private final Path path;
        private final long size;
        private final String type;

        LocalFile(Path path) throws IOException {
            this.path = path.toAbsolutePath();
            size = Files.size(this.path);
            if (size <= 0 || size > LocalImageStorage.MAX_BYTES) {
                throw new IOException("Image must be 1 byte to 20 MiB");
            }

            try (var input = ImageIO.createImageInputStream(this.path.toFile())) {
                var readers = ImageIO.getImageReaders(input);
                if (!readers.hasNext()) {
                    throw new IOException("Unsupported image");
                }

                var reader = readers.next();
                try {
                    String format = reader.getFormatName();
                    type = format.equalsIgnoreCase("jpeg")
                        ? "image/jpeg"
                        : format.equalsIgnoreCase("png")
                            ? "image/png"
                            : "";
                    if (type.isEmpty()) {
                        throw new IOException("Expected JPEG or PNG");
                    }
                } finally {
                    reader.dispose();
                }
            }
        }

        public String getName() {
            return "file";
        }

        public String getOriginalFilename() {
            return path.getFileName().toString();
        }

        public String getContentType() {
            return type;
        }

        public boolean isEmpty() {
            return size == 0;
        }

        public long getSize() {
            return size;
        }

        public byte[] getBytes() throws IOException {
            return Files.readAllBytes(path);
        }

        public InputStream getInputStream() throws IOException {
            return Files.newInputStream(path);
        }

        public void transferTo(File destination) throws IOException {
            Files.copy(path, destination.toPath());
        }
    }
}
