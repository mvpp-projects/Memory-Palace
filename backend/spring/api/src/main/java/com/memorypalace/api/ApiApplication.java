package com.memorypalace.api;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class ApiApplication {

	public static void main(String[] args) {
		if (args.length > 0 && args[0].equals("cli")) {
			System.exit(com.memorypalace.api.cli.ImagePipelineCli.run(java.util.Arrays.copyOfRange(args, 1, args.length)));
			return;
		}
		SpringApplication.run(ApiApplication.class, args);
	}

}
