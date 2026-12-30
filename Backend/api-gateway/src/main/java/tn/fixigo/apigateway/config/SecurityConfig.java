package tn.fixigo.apigateway.config;

import org.springframework.context.annotation.Bean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.web.SecurityFilterChain;

import java.util.*;

@Configuration
@EnableWebSecurity
public class SecurityConfig {
    private final RestClient catalogue;

    public SecurityConfig(@Value("${fixigo.catalogue-url:http://localhost:8186}") String catalogueUrl) {
        var requests = new SimpleClientHttpRequestFactory();
        requests.setConnectTimeout(700);
        requests.setReadTimeout(1200);
        catalogue = RestClient.builder().baseUrl(catalogueUrl).requestFactory(requests).build();
    }

    private void addCatalogueAuthorities(String token, List<GrantedAuthority> authorities) {
        try {
            var application = catalogue.get().uri("/api/professionals/application")
                    .headers(headers -> headers.setBearerAuth(token))
                    .retrieve().body(Map.class);
            if (application != null && "APPROVED".equals(application.get("status"))) {
                authorities.add(new SimpleGrantedAuthority("ROLE_ARTISAN"));
            }
        } catch (HttpClientErrorException.NotFound noApplication) {
            authorities.add(new SimpleGrantedAuthority("BOOKING_CLIENT"));
        } catch (RestClientException unavailable) {
            // A client may book only after the catalogue confirms there is no artisan application.
        }
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .csrf(csrf -> csrf.disable())
            .cors(Customizer.withDefaults())
            .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers("/actuator/**", "/swagger-ui/**", "/swagger-ui.html", "/v3/api-docs/**", "/*/v3/api-docs").permitAll()
                .requestMatchers("/api/professionals/application").hasAnyRole("CLIENT", "ARTISAN")
                .requestMatchers(HttpMethod.GET, "/api/offers/**", "/api/categories/**", "/api/professionals/**", "/api/reviews/**").permitAll()
                // Admin-only endpoints
                .requestMatchers(HttpMethod.GET, "/api/payments/stats").hasRole("ADMIN")
                .requestMatchers(HttpMethod.POST, "/api/payments/*/refunds").hasRole("ADMIN")
                .requestMatchers(HttpMethod.PATCH, "/api/professionals/*/approve").hasRole("ADMIN")
                .requestMatchers(HttpMethod.PATCH, "/api/complaints/*/status").hasRole("ADMIN")
                // Artisan & Admin endpoints
                .requestMatchers(HttpMethod.POST, "/api/offers/**", "/api/slots/**").hasAnyRole("ARTISAN", "ADMIN")
                .requestMatchers(HttpMethod.PUT, "/api/offers/**").hasAnyRole("ARTISAN", "ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/offers/**", "/api/slots/**").hasAnyRole("ARTISAN", "ADMIN")
                .requestMatchers(HttpMethod.POST, "/api/bookings").hasAnyAuthority("BOOKING_CLIENT", "ROLE_ADMIN")
                .requestMatchers(HttpMethod.PATCH, "/api/bookings/*/accept", "/api/bookings/*/complete").hasAnyRole("ARTISAN", "ADMIN")
                // All other API endpoints require valid JWT (CLIENT, ARTISAN, or ADMIN)
                .requestMatchers("/api/**").authenticated()
                .anyRequest().permitAll()
            )
            .oauth2ResourceServer(oauth -> oauth
                .jwt(jwt -> jwt.jwtAuthenticationConverter(keycloakJwtConverter()))
            );
        return http.build();
    }

    @Bean
    public JwtAuthenticationConverter keycloakJwtConverter() {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(jwt -> {
            List<GrantedAuthority> authorities = new ArrayList<>();
            Map<String, Object> realmAccess = jwt.getClaim("realm_access");
            if (realmAccess != null && realmAccess.get("roles") instanceof Collection<?> roles) {
                for (Object r : roles) {
                    authorities.add(new SimpleGrantedAuthority("ROLE_" + r.toString().toUpperCase()));
                }
            }
            if (authorities.contains(new SimpleGrantedAuthority("ROLE_CLIENT"))
                    && !authorities.contains(new SimpleGrantedAuthority("ROLE_ARTISAN"))
                    && !authorities.contains(new SimpleGrantedAuthority("ROLE_ADMIN"))) {
                addCatalogueAuthorities(jwt.getTokenValue(), authorities);
            }
            return authorities;
        });
        return converter;
    }
}
