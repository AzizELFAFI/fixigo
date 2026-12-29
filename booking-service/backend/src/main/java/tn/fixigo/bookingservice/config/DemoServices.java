package tn.fixigo.bookingservice.config;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import org.springframework.amqp.core.ExchangeTypes;
import org.springframework.amqp.rabbit.annotation.*;
import org.springframework.amqp.rabbit.annotation.Queue;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Catalogue et disponibilites de demonstration (profil "demo" uniquement). */
@Profile("demo")
@RestController
@RequestMapping("/demo/api")
public class DemoServices {
    record Offer(UUID id, String title, BigDecimal price, Integer durationMinutes, boolean active,
                 UUID professionalId, String professionalName) {}
    record Professional(UUID id, String name, String username, String email) {}
    record Slot(String id, String professionalId, LocalDate date, LocalTime startTime, boolean available) {}

    private static final UUID KARIM = new UUID(2, 1);
    private static final UUID NOUR = new UUID(2, 2);
    private static final Pattern SLOT_ID = Pattern.compile("\"slotId\":\"([^\"]+)\"");
    private final Set<String> blocked = ConcurrentHashMap.newKeySet();

    private Offer offer(int n, String title, int price, int minutes, UUID pro, String name) {
        return new Offer(new UUID(1, n), title, BigDecimal.valueOf(price), minutes, true, pro, name);
    }

    @GetMapping("/offers")
    public List<Offer> offers() {
        return List.of(
            offer(1, "Réparation de fuite", 60, 60, KARIM, "Karim Plomberie"),
            offer(2, "Pose de chauffe-eau", 120, 120, KARIM, "Karim Plomberie"),
            offer(3, "Entretien climatiseur", 80, 90, NOUR, "Nour Clim"));
    }

    @GetMapping("/offers/{id}")
    public Offer offer(@PathVariable UUID id) {
        return offers().stream().filter(o -> o.id().equals(id)).findFirst()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @GetMapping("/professionals")
    public List<Professional> professionals() {
        return List.of(new Professional(KARIM, "Karim Plomberie", "artisan", "artisan@example.test"));
    }

    /** Creneaux des 4 prochains jours, toujours dans le futur. */
    @GetMapping("/slots")
    public List<Slot> slots(@RequestParam UUID professionalId) {
        LocalDate today = LocalDate.now(ZoneId.of("Africa/Tunis"));
        List<Slot> result = new ArrayList<>();
        for (int day = 1; day <= 4; day++) {
            for (int hour : new int[] {9, 14}) {
                LocalDate date = today.plusDays(day);
                String id = professionalId + "_" + date + "_" + hour;
                result.add(new Slot(id, professionalId.toString(), date, LocalTime.of(hour, 0), !blocked.contains(id)));
            }
        }
        return result;
    }

    @GetMapping("/slots/{id}")
    public Slot slot(@PathVariable String id) {
        try {
            return slots(UUID.fromString(id.split("_")[0])).stream().filter(s -> s.id().equals(id)).findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
    }

    @PostMapping("/slots/{id}/block")
    public Map<String, Object> block(@PathVariable String id) {
        if (!blocked.add(id)) throw new ResponseStatusException(HttpStatus.CONFLICT);
        return Map.of("id", id, "available", false);
    }

    /** Annulation : le creneau est libere par l'evenement RabbitMQ, comme avec availability-service. */
    @RabbitListener(bindings = @QueueBinding(
        value = @Queue(value = "fixigo.demo.slots.queue", durable = "true"),
        exchange = @Exchange(value = RabbitMQConfig.EXCHANGE, type = ExchangeTypes.TOPIC),
        key = "booking.cancelled"))
    public void release(String payload) {
        var match = SLOT_ID.matcher(payload);
        if (match.find()) blocked.remove(match.group(1));
    }
}
