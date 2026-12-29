# FixiGo — booking-service

Microservice de réservation : création avec contrôle de l'offre et du créneau, cycle
`PENDING → ACCEPTED → COMPLETED` (ou `CANCELLED`), historique, événements RabbitMQ, sécurité Keycloak.

## Contenu

| Dossier | Rôle |
|---|---|
| `backend/` | Spring Boot 4 / Java 17 |
| `frontend/` | React + Vite (client, artisan, administration) |
| `demo/` | Realm Keycloak local et test de bout en bout |
| `compose.yaml` | PostgreSQL, Adminer, RabbitMQ, Keycloak, API, web |

## Lancer

```bash
cd booking-service
docker compose up -d --build
```

| URL | Service |
|---|---|
| http://127.0.0.1:15175 | Application |
| http://127.0.0.1:18083 | Adminer (serveur `database`, base `booking_db`, `booking` / `booking_local`) |
| http://127.0.0.1:15675 | RabbitMQ (`guest` / `guest`) |

Test : `node demo/check.mjs`. Arrêt : `docker compose down`.

## Mode autonome

Le profil `demo` simule catalogue-service et availability-service (`DemoServices.java`) ;
dans l'architecture complète, le service les appelle via Eureka.
Les comptes et mots de passe de ce dossier servent uniquement à la démonstration locale.
