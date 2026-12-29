# Guide de Soutenance & Démonstration — FixiGo (AWD)

**Étudiant** : Bahri Mohamed — **Classe** : 4SSA14 — **École** : ESPRIT
**Projet source** : https://github.com/mohamedlbahri478/FixiGo-AWD

---

## 1. Démarrage de la version intégrée

[Projet intégré sur GitHub](https://github.com/AzizELFAFI/fixigo/tree/main) · [Ports, stockage et architecture](../../README.md)

```bash
docker compose up -d --build
docker compose ps -a
```

Attendre les 16 conteneurs et tester [le catalogue via la Gateway](http://localhost:9090/api/offers). Vérifier que les six offres sont disponibles sur une installation neuve.

## 2. Comptes de démonstration Keycloak (Realm `FixiGo`)

| Rôle | Utilisateur | Mot de passe | Accès |
|---|---|---|---|
| **CLIENT** | `client1` | `client123` | Catalogue, Espace Client (réserver, payer, facture PDF, avis, réclamation) |
| **ARTISAN** | `artisan1` | `artisan123` | Catalogue, Espace Artisan (offres, créneaux, accepter/terminer, notifications, revenus) |
| **ADMIN** | `admin1` | `admin123` | Tous les espaces + Administration (stats financières, approbation artisans, remboursements, réclamations) |

---

## 3. Scénario de démonstration live (5 minutes)

1. **Eureka & Santé** : ouvrir `http://localhost:8762` -> montrer les 6 services Spring `UP`.
2. **Swagger unifié** : ouvrir `http://localhost:9090/swagger-ui/index.html` -> basculer entre les 5 microservices.
3. **Authentification OIDC PKCE (Client)** : ouvrir `http://localhost:5174` -> cliquer **Connexion** -> se connecter avec `client1` -> montrer le menu adapté au rôle CLIENT -> tester `/admin` -> **403 Accès refusé**.
4. **Parcours métier complet** :
   - Avec `artisan1`, créer un créneau futur à Tunis puis se déconnecter.
   - Avec `client1`, réserver la réparation de fuite de Karim sur ce créneau.
   - **Artisan** (`artisan1`) : accepter puis terminer l'intervention, montrer les créneaux MongoDB et les notifications RabbitMQ (`http://localhost:15673`).
   - **Client** (`client1`) : payer l'intervention terminée (vérification OpenFeign vers Booking), télécharger la **Facture PDF**, publier un **Avis 5★** et ouvrir une réclamation.
   - **Admin** (`admin1`) : consulter les statistiques financières, approuver un artisan `PENDING`, résoudre une réclamation, effectuer un remboursement.
