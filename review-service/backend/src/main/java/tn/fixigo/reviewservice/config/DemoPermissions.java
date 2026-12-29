package tn.fixigo.reviewservice.config;

import java.util.*;
import org.springframework.context.annotation.*;
import org.springframework.http.HttpMethod;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@Profile("demo")
public class DemoPermissions {
    @Bean
    SecurityFilterChain complaints(HttpSecurity http) throws Exception {
        return http.securityMatcher("/api/complaints/**")
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .csrf(c -> c.disable())
            .authorizeHttpRequests(a -> a
                .requestMatchers(HttpMethod.GET, "/api/complaints/**").authenticated()
                .anyRequest().access((auth, context) -> {
                    String role = "POST".equals(context.getRequest().getMethod()) ? "CLIENT" : "ADMIN";
                    boolean allowed = auth.get().getPrincipal() instanceof Jwt jwt
                        && jwt.getClaim("realm_access") instanceof Map<?, ?> realm
                        && realm.get("roles") instanceof Collection<?> roles && roles.contains(role);
                    return new AuthorizationDecision(allowed);
                }))
            .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults())).build();
    }
}
