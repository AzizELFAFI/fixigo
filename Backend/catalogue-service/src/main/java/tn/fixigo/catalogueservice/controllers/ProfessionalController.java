package tn.fixigo.catalogueservice.controllers;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.dao.DataIntegrityViolationException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tn.fixigo.catalogueservice.services.ArtisanIdentity;
import tn.fixigo.catalogueservice.dto.Dtos.*;
import tn.fixigo.catalogueservice.entities.Professional;
import tn.fixigo.catalogueservice.exceptions.GlobalExceptionHandler.ConflictException;
import tn.fixigo.catalogueservice.exceptions.GlobalExceptionHandler.NotFoundException;
import tn.fixigo.catalogueservice.repositories.ProfessionalRepository;

import java.net.URI;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/professionals")
@RequiredArgsConstructor
@Tag(name = "Professionals", description = "Artisans / professionnels")
public class ProfessionalController {

    private final ProfessionalRepository repo;
    private final ArtisanIdentity identity;

    public record ArtisanApplication(@NotBlank @Size(max = 100) String city) {}

    @GetMapping("/application")
    public ProfessionalResponse myApplication(JwtAuthenticationToken auth) {
        return repo.findByKeycloakUserId(auth.getToken().getSubject())
                .map(ProfessionalResponse::from)
                .orElseThrow(() -> new NotFoundException("Aucune demande artisan."));
    }

    @PostMapping("/application")
    public ResponseEntity<ProfessionalResponse> apply(@Valid @RequestBody ArtisanApplication request,
                                                       JwtAuthenticationToken auth) {
        var token = auth.getToken();
        var existing = repo.findByKeycloakUserId(token.getSubject());
        if (existing.isPresent()) {
            return ResponseEntity.ok(ProfessionalResponse.from(existing.get()));
        }
        String username = identity.username(auth);
        String name = token.getClaimAsString("name");
        try {
            Professional profile = repo.saveAndFlush(Professional.builder()
                    .name(name == null || name.isBlank() ? username : name)
                    .username(username)
                    .keycloakUserId(token.getSubject())
                    .city(request.city().strip())
                    .status("PENDING")
                    .build());
            return ResponseEntity.status(HttpStatus.CREATED).body(ProfessionalResponse.from(profile));
        } catch (DataIntegrityViolationException error) {
            return repo.findByKeycloakUserId(token.getSubject())
                    .map(ProfessionalResponse::from)
                    .map(ResponseEntity::ok)
                    .orElseThrow(() -> new ConflictException(
                            "Un profil existe déjà pour cet utilisateur."));
        }
    }

    @GetMapping
    @Operation(summary = "Lister les professionnels (filtres city, status)")
    public List<ProfessionalResponse> list(@RequestParam(required = false) String city,
                                           @RequestParam(required = false) String status,
                                           Authentication auth) {
        List<Professional> l;
        if (city != null) l = repo.findByCityIgnoreCase(city);
        else if (status != null) l = repo.findByStatus(status.toUpperCase());
        else l = repo.findAll();
        return l.stream().filter(profile -> visible(profile, auth)).map(ProfessionalResponse::from).toList();
    }

    @GetMapping("/me")
    @Operation(summary = "Profil Professional de l'artisan connecte (derive du JWT Keycloak)")
    public ProfessionalResponse me(Authentication auth) {
        return ProfessionalResponse.from(identity.requireProfessional(auth));
    }

    @GetMapping("/{id}")
    public ProfessionalResponse get(@PathVariable UUID id, Authentication auth) {
        Professional profile = find(id);
        if (!visible(profile, auth)) {
            throw new NotFoundException("Professionnel introuvable : " + id);
        }
        return ProfessionalResponse.from(profile);
    }

    private boolean visible(Professional profile, Authentication auth) {
        return profile.getKeycloakUserId() == null || "APPROVED".equals(profile.getStatus()) || identity.isAdmin(auth);
    }

    @PostMapping
    public ResponseEntity<ProfessionalResponse> create(@Valid @RequestBody ProfessionalRequest r) {
        Professional p = repo.save(Professional.builder().name(r.name()).city(r.city())
                .status(r.status() == null ? "PENDING" : r.status().toUpperCase())
                .phone(r.phone()).email(r.email()).bio(r.bio()).build());
        return ResponseEntity.created(URI.create("/api/professionals/" + p.getId())).body(ProfessionalResponse.from(p));
    }

    @PutMapping("/{id}")
    public ProfessionalResponse update(@PathVariable UUID id, @Valid @RequestBody ProfessionalRequest r) {
        Professional p = find(id);
        p.setName(r.name());
        p.setCity(r.city());
        if (r.status() != null && p.getKeycloakUserId() == null) p.setStatus(r.status().toUpperCase());
        p.setPhone(r.phone());
        p.setEmail(r.email());
        p.setBio(r.bio());
        return ProfessionalResponse.from(repo.save(p));
    }

    @PatchMapping("/{id}/approve")
    @Operation(summary = "Valider un professionnel (admin)")
    public ProfessionalResponse approve(@PathVariable UUID id) {
        Professional p = find(id);
        p.setStatus("APPROVED");
        return ProfessionalResponse.from(repo.save(p));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        repo.delete(find(id));
    }

    private Professional find(UUID id) {
        return repo.findById(id).orElseThrow(() -> new NotFoundException("Professionnel introuvable : " + id));
    }
}
