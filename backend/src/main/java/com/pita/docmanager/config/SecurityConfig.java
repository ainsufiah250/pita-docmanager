package com.pita.docmanager.config;

import com.pita.docmanager.service.UserService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;

/** Decides who can use which part of the API. */
@Configuration
public class SecurityConfig {

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SecurityFilterChain security(HttpSecurity http, UserService users) throws Exception {
        return http
                .authorizeHttpRequests(rules -> rules
                        .requestMatchers("/api/auth/**").permitAll()         // log in, log out, first setup
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")   // users and categories
                        .requestMatchers("/api/agent/records/run").hasRole("ADMIN") // start the Records Agent now
                        .requestMatchers("/api/**").hasAnyRole("STAFF", "ADMIN")
                        .anyRequest().permitAll())
                .addFilterBefore(new SessionFilter(users), AnonymousAuthenticationFilter.class)
                .cors(Customizer.withDefaults()) // uses CorsConfig
                // Not needed here: the session cookie is SameSite=Strict, so other websites cannot send it.
                .csrf(csrf -> csrf.disable())
                // SessionFilter does the login session. Without none(), Spring would change the cookie on every request,
                // and pages that load several things at once would log people out.
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS).sessionFixation(f -> f.none()))
                .requestCache(cache -> cache.disable())
                .exceptionHandling(e -> e.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                // Only our own website may show the original file inside the review form.
                .headers(h -> h
                        .frameOptions(f -> f.disable())
                        .contentSecurityPolicy(c -> c.policyDirectives("frame-ancestors 'self' http://localhost:5173")))
                .build();
    }
}
