package tn.fixigo.reviewservice.config;

import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;
import tn.fixigo.reviewservice.clients.BookingClient.BookingDto;
import tn.fixigo.reviewservice.exceptions.GlobalExceptionHandler.NotFoundException;

@Profile("demo")
@RestController
@RequestMapping("/demo/api/bookings")
public class DemoBookings {
    record Intervention(UUID id, String title, String artisan, UUID professionalId) {}

    private Intervention example(int n, String title, String artisan, int pro) {
        return new Intervention(new UUID(1, n), title, artisan, new UUID(2, pro));
    }

    @GetMapping
    public List<Intervention> list() {
        return List.of(
            example(1, "Réparation de fuite", "Karim Plomberie", 1),
            example(2, "Entretien climatiseur", "Nour Clim", 2),
            example(3, "Installation électrique", "Sami Électricité", 3),
            example(4, "Ménage complet", "Leïla Ménage", 4),
            example(5, "Pose de chauffe-eau", "Karim Plomberie", 1),
            example(6, "Dépannage électrique", "Sami Électricité", 3));
    }

    @GetMapping("/{id}")
    public BookingDto get(@PathVariable UUID id) {
        var item = list().stream().filter(i -> i.id().equals(id)).findFirst()
            .orElseThrow(() -> new NotFoundException("Intervention inconnue"));
        return new BookingDto(id, "client", item.professionalId(), "COMPLETED");
    }
}
