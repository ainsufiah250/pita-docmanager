package com.pita.docmanager;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** The default user of Spring Security is turned off, because the accounts are in our own database. */
@EnableScheduling // starts the Records Agent every night and after new uploads
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class DocManagerApplication {
    public static void main(String[] args) {
        SpringApplication.run(DocManagerApplication.class, args);
    }
}
