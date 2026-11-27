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
          signup [EMAIL]
              Create an account and start a logged-in interactive session.
          login [EMAIL]
              Start an interactive session; enter logout, exit, or 0 to quit.
          help
              Show this help.

        Requirements:
          MySQL must be configured. Analysis requires the local Python API.
          Email (if omitted) and password are prompted for at login.
          Signup also prompts for a display name and password confirmation.
          Passwords are never accepted as command-line arguments.
          Without a Java console, password input is visible while typing.
          After login, use the numbered menu for all image operations.
          Single and batch uploads prompt for --defer to queue analysis for later.
          This CLI calls backend services directly and does not start the web server.

        Output and exit codes:
          JSON results are written to stdout; diagnostics are written to stderr.
          0  Help displayed or session ended.
          1  Login, signup, or runtime failure.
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
                throw new IllegalArgumentException("Missing " + key);
            }
            return value;
        }
    }

    public static Options parse(String[] args) {
        if (args.length == 0 || !Set.of("signup", "login", "help").contains(args[0])) {
            throw new IllegalArgumentException("Choose login, signup, or help");
        }
        if (args.length > (args[0].equals("help") ? 1 : 2)) {
            throw new IllegalArgumentException("Too many arguments for " + args[0]);
        }
        if (args.length == 2 && (args[1].isBlank() || args[1].startsWith("--"))) {
            throw new IllegalArgumentException("Provide an email or omit it to be prompted");
        }
        return new Options(args[0], args.length == 2 ? Map.of("email", args[1]) : Map.of());
    }
    public static int run(String[] args) {
        if (args.length == 0) {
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

        if (options.command().equals("help")) {
            System.out.print(HELP);
            return 0;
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
            String email = options.values().get("email");
            if (email == null) {
                email = console.readLine("Email: ");
            }
            var login = context.getBean(CliLogin.class);
            String owner;
            if (options.command().equals("signup")) {
                String displayName = console.readLine("Display name: ");
                char[] password = console.readPassword("Password: ");
                try {
                    owner = login.signup(email, displayName, password,
                            console.readPassword("Confirm password: "));
                } finally {
                    if (password != null) java.util.Arrays.fill(password, '\0');
                }
                console.printf("Account created.%n");
            } else {
                owner = login.authenticate(email, console.readPassword("Password: "));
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

                    console.printf("Choose a menu number, menu, help, or logout.%n");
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
