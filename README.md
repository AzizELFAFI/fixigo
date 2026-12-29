# FixiGo · Services à domicile en Tunisie

FixiGo permet à un client de trouver un artisan, de choisir un créneau et de suivre une intervention jusqu’au paiement simulé et à la facture PDF. L’artisan gère ses offres et son agenda. L’administrateur valide les profils, organise le catalogue et traite les réclamations.

**Architecture Web Distribuée · ESPRIT 4SSA14**

React 19 · Vite · Spring Boot 4 · Java 17 · Spring Cloud · Keycloak · RabbitMQ · PostgreSQL · MySQL · MongoDB · Docker Compose

[Installation](#installation) · [Comptes](#comptes) · [Démonstration](#démonstration) · [Architecture](#architecture) · [Bases de données](#bases-de-données) · [API et tests](#api-et-tests) · [Dépannage](#dépannage)

## Installation

La branche `main` contient **l’application intégrée**. Les branches spécialisées sont indépendantes. Il suffit de cloner `main`.

### Prérequis

- Git et Docker Desktop en mode conteneurs Linux, ou Docker Engine avec la commande `docker compose`.
- Une connexion Internet pour le premier téléchargement des images et dépendances.
- Les ports locaux indiqués plus bas doivent être libres. Si une autre copie de FixiGo tourne sur la machine, l’arrêter avant le démarrage.

### Premier démarrage

```bash
git clone --branch main --single-branch https://github.com/AzizELFAFI/fixigo.git
cd fixigo
docker compose config --quiet
docker compose up -d --build
docker compose ps -a
```

Le premier build peut prendre plusieurs minutes. Docker compile Java et React. Aucune installation locale de Maven, Node.js ou des bases n’est nécessaire.

1. Attendre le démarrage des **16 conteneurs**. Le frontend attend que la Gateway puisse lire les offres et les avis. Le statut `running` peut précéder la disponibilité des applications Spring.
2. Dans [Eureka](http://localhost:8762), vérifier que la Gateway et les cinq services métier sont `UP`.
3. Ouvrir **[FixiGo](http://localhost:5174)**, puis cliquer sur **Connexion**. Utiliser `localhost` dans le navigateur pour garder la même origine que les redirections Keycloak.

> Sur une installation neuve, le catalogue contient quatre catégories, quatre artisans et six offres. Les créneaux et réservations sont créés pendant la démonstration. Le dépôt ne transporte ni les volumes Docker d’un autre ordinateur ni les sessions de ses utilisateurs.

## Comptes

Les comptes locaux sont importés depuis [le realm FixiGo](Backend/api-gateway/keycloak/FixiGo-realm.json). Les mots de passe ci-dessous sont publics et réservés à la démonstration.

| Utilisateur | Mot de passe | Profil initial |
|---|---|---|
| `client1` | `client123` | Client |
| `artisan1` | `artisan123` | Karim Plombier · Tunis |
| `artisan2` | `artisan123` | Sami Électricien · Ariana |
| `artisan3` | `artisan123` | Leila Ménage · Tunis |
| `artisan4` | `artisan123` | Nour Clim · Sousse, en attente d’approbation |
| `admin1` | `admin123` | Administration de FixiGo |

L’administrateur technique de Keycloak utilise un compte distinct. Le statut d’approbation appartient au profil professionnel du catalogue. Un artisan en attente peut se connecter, mais doit être approuvé pour créer des offres et des créneaux.

## Démonstration

Pour essayer plusieurs rôles, se déconnecter entre les étapes ou utiliser des profils de navigateur distincts.

| Étape | Compte | Manipulation et résultat attendu |
|---|---|---|
| 1 | artisan1 | Dans **Espace Artisan**, créer un créneau futur, par exemple demain de 08 h à 09 h. Un créneau de 09 h à 10 h est accepté, un doublon ou un chevauchement est refusé. |
| 2 | client1 | Dans le catalogue, choisir **Réparation fuite d’eau** à Tunis, renseigner l’adresse et sélectionner le créneau. La réservation est en attente. |
| 3 | artisan1 | Accepter l’intervention puis la terminer. Le client peut consulter les changements de statut. |
| 4 | client1 | Payer avec le mode simulé puis télécharger la facture PDF. Aucun transfert bancaire réel n’est effectué. |
| 5 | client1 | Publier une note et un commentaire pour cette intervention terminée. Un deuxième avis pour la même réservation est refusé. Une réclamation peut aussi être déposée. |
| 6 | admin1 | Consulter les statistiques, traiter la réclamation, gérer les catégories ou approuver Nour Clim. Les catégories associées à des offres sont protégées contre la suppression. |

Pour tester l’annulation, créer une deuxième réservation et l’annuler avant la fin de l’intervention. RabbitMQ déclenche la libération du créneau. Actualiser l’agenda après quelques secondes.

## Architecture

La Gateway expose les routes métier sur le port 9090. Eureka indique où joindre chaque instance. Les requêtes HTTP internes passent par OpenFeign. RabbitMQ diffuse les changements d’état aux services abonnés.

```mermaid
flowchart TB
    UI["React et Nginx · 5174"] -->|"OIDC avec PKCE"| KC["Keycloak · 8181"]
    UI -->|"HTTP et JWT"| GW["API Gateway · 9090"]
    GW -->|"Clés publiques"| KC
    GW -->|"Découverte"| EU["Eureka · 8762"]
    GW --> CAT["Catalogue"]
    GW --> B["Réservations"]
    GW --> A["Disponibilités"]
    GW --> P["Paiements"]
    GW --> R["Avis et réclamations"]
    CAT --> CDB[("MySQL · catalogue_db")]
    B --> BDB[("PostgreSQL · booking_db")]
    A --> ADB[("MongoDB · fixigo_availability")]
    P --> PDB[("MySQL · payment_db")]
    R --> RDB[("MongoDB · review_db")]
    B -->|"booking.*"| MQ["RabbitMQ · fixigo.events"]
    P -->|"payment.*"| MQ
    MQ -.-> A
    MQ -.-> B
    MQ -.-> R
```

### Parcours d’une réservation

```mermaid
sequenceDiagram
    actor C as Client
    participant G as Gateway
    participant B as Booking
    participant K as Catalogue
    participant A as Availability
    participant Q as RabbitMQ
    C->>G: Choisir une offre et un créneau
    G->>B: POST /api/bookings
    B->>K: Vérifier l’offre, le prix et l’artisan
    K-->>B: Offre active
    B->>A: Vérifier l’artisan, la date et la disponibilité
    B->>A: Bloquer le créneau pour la réservation
    alt Créneau indisponible
        A-->>B: Conflit
        B-->>G: HTTP 409
        G-->>C: Demander un autre créneau
    else Créneau bloqué
        A-->>B: Confirmation
        B->>B: Enregistrer le statut et son historique
        B->>Q: booking.created
        Q-->>A: Créer les notifications
        B-->>G: HTTP 201
        G-->>C: Réservation confirmée
    end
```

Le serveur déduit l’heure du créneau et vérifie qu’il appartient au professionnel de l’offre. Un créneau manquant déclenche une erreur 400. Les créneaux passés ne peuvent pas être réservés.

### Cycle de vie

```mermaid
stateDiagram-v2
    [*] --> PENDING : réservation
    PENDING --> ACCEPTED : acceptation
    PENDING --> CANCELLED : annulation
    ACCEPTED --> CANCELLED : annulation
    ACCEPTED --> COMPLETED : intervention terminée
    CANCELLED --> [*]
    COMPLETED --> [*]
```

Le paiement est suivi séparément dans le champ `paid`. En profil `real`, le service de paiement consulte une réservation réelle, vérifie le montant et simule le règlement. Le client peut publier un avis sur sa propre réservation terminée. Les artisans et administrateurs consultent les avis.

### Authentification

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant F as React
    participant K as Keycloak
    participant G as Gateway
    participant S as Service métier
    U->>F: Connexion
    F->>K: Demande OIDC avec challenge PKCE
    K-->>F: Redirection avec code et état
    F->>K: Échange du code et du vérificateur
    K-->>F: Jeton d’accès JWT
    F->>G: Authorization Bearer
    G->>K: Récupération des clés si nécessaire
    G->>S: Requête autorisée avec jeton
    S-->>F: Résultat via la Gateway
```

Les rôles `CLIENT`, `ARTISAN` et `ADMIN` déterminent les écrans visibles. La Gateway vérifie les accès aux routes protégées. Les services concernés vérifient aussi le propriétaire des offres, des interventions, des créneaux et des avis.

### Événements

| Clé de routage | Émetteur | Effet principal |
|---|---|---|
| `booking.created`, `booking.accepted` | Booking | Notifications liées à la réservation |
| `booking.completed` | Booking | Notification et traitement côté Review |
| `booking.cancelled` | Booking | Notification et libération du créneau |
| `payment.completed` | Payment | Booking passe à `paid=true` et Availability notifie le client |
| `payment.refunded` | Payment | Notification de remboursement |

## Services et interfaces

Les liens sont prévus pour une installation locale. Le navigateur appelle la Gateway sur `http://localhost:9090/api`. Les conteneurs utilisent les noms DNS du réseau Docker et les ports internes.

| Service | Responsabilité et routes | Port interne | Interface locale |
|---|---|---:|---|
| [Frontend](Frontend) | React, Vite, Nginx | 80 | [Application](http://localhost:5174) |
| [API Gateway](Backend/api-gateway) | Routage, JWT et documentation unifiée | 9000 | [Swagger](http://localhost:9090/swagger-ui.html) |
| [Eureka](Backend/eureka-server) | Registre des services | 8761 | [Instances](http://localhost:8762) |
| [Catalogue](Backend/catalogue-service) | `/offers`, `/categories`, `/professionals` | 8086 | [Swagger](http://localhost:8186/swagger-ui.html) |
| [Booking](Backend/booking-service) | `/bookings` et historique | 8087 | [Swagger](http://localhost:8187/swagger-ui.html) |
| [Review](Backend/review-service) | `/reviews`, `/complaints` | 8088 | [Swagger](http://localhost:8188/swagger-ui.html) |
| [Availability](Backend/availability-service) | `/slots`, `/notifications` | 8089 | [Swagger](http://localhost:8189/swagger-ui.html) |
| [Payment](Backend/payment-service) | `/payments`, `/invoices` et remboursements | 8094 | [Swagger](http://localhost:8194/swagger-ui.html) |
| Keycloak | Realm `FixiGo`, client `fixigo-frontend` | 8080 | [Console](http://localhost:8181/admin/) · `admin` / `admin` |
| RabbitMQ | Événements, AMQP local 5673 | 5672 / 15672 | [Console](http://localhost:15673) · `guest` / `guest` |

## Bases de données

Dans **Adminer**, ouvrir le lien de la base et saisir son mot de passe. Choisir une table puis **Sélectionner les données**. PostgreSQL utilise le schéma `public`. Dans **Mongo Express**, choisir la collection à examiner. Les identifiants Mongo Express concernent l’interface web en lecture seule.

| Métier | Interface et base | Serveur Docker | Port hôte | Identifiant | Mot de passe |
|---|---|---|---:|---|---|
| Catalogue | [MySQL · catalogue_db](http://127.0.0.1:8081/?server=catalogue-mysql&username=catalogue&db=catalogue_db) | catalogue-mysql | 3309 | catalogue | catalogue_local |
| Réservations | [PostgreSQL · booking_db](http://127.0.0.1:8081/?pgsql=postgres&username=booking&db=booking_db) | postgres | 5433 | booking | booking_local |
| Avis | [MongoDB · review_db](http://127.0.0.1:8082/db/review_db) | mongodb | 27018 | fixigo | mongo_local |
| Paiements | [MySQL · payment_db](http://127.0.0.1:8081/?server=mysql&username=root&db=payment_db) | mysql | 3308 | root | root |
| Disponibilités | [MongoDB · fixigo_availability](http://127.0.0.1:8082/db/fixigo_availability) | mongodb | 27018 | fixigo | mongo_local |

### Modèle de données

Les traits pleins représentent des relations internes. Les pointillés indiquent des références logiques par identifiant entre services. Aucune jointure SQL entre les bases n’est nécessaire.

```mermaid
erDiagram
    categories ||--o{ service_offers : classe
    professionals ||--o{ service_offers : propose
    professionals ||..o{ availability_slots : planifie
    service_offers ||..o{ bookings : concerne
    availability_slots ||..o{ bookings : historique
    bookings ||--o{ booking_status_history : trace
    bookings ||..o| reviews : recoit
    bookings ||..o{ complaints : motive
    bookings ||..o| payments : reglement
    payments ||--o| invoices : facture
    payments ||--o{ refunds : rembourse
```

Un créneau peut être réutilisé après annulation. MongoDB conserve également les messages destinés aux utilisateurs dans `notifications`. Les comptes et rôles appartiennent à Keycloak.

## API et tests

### Vérifications rapides

```bash
curl http://localhost:9090/actuator/health
curl http://localhost:9090/api/categories
curl "http://localhost:9090/api/offers?city=Tunis"
```

### Scénario reproductible

Avec Python 3.9 ou plus récent, sans dépendances supplémentaires, lancer depuis la racine après le démarrage complet.

```bash
python scripts/demo.py
```

Le [script](scripts/demo.py) utilise les comptes de démonstration. Il vérifie les autorisations, la réservation, le refus des doublons, le paiement simulé, le PDF, les avis, la résolution d’une réclamation et la libération d’un créneau. **Il écrit des données de démonstration durables**, dont deux réservations. Utiliser une installation dédiée aux essais.

### Postman

Importer [la collection intégrée](FixiGo_Complete.postman_collection.json). Les variables par défaut ciblent la Gateway sur 9090 et Keycloak sur 8181. Chaque requête **Login** remplace le jeton courant.

1. Exécuter **List Offers (Public)** pour initialiser `offerId` et `professionalId` avec une offre de Karim.
2. Exécuter **Login ARTISAN**, puis **Create Slot**. Par défaut, la date est calculée à J+2. Pour répéter le test, ajouter une variable de collection `demoDate` au format `AAAA-MM-JJ` sur une date future libre.
3. Passer à **Login CLIENT**, puis **Create Booking**.
4. Revenir à **Login ARTISAN**, puis exécuter **Accept Booking** et **Complete Booking**.
5. Repasser à **Login CLIENT** pour le paiement, la facture, l’avis et la réclamation. Utiliser **Login ADMIN** pour les statistiques et remboursements.

La [collection Payment](FixiGo_Payment.postman_collection.json) vise directement le port 8194 pour le diagnostic local. Les exemples de simulation isolée peuvent nécessiter le profil `mock`. Avec Docker, utiliser un identifiant de réservation terminée et non payée.

## Structure du dépôt

```text
Backend/
  api-gateway/            Routage et import du realm Keycloak
  eureka-server/          Découverte des services
  catalogue-service/      Offres, catégories et artisans
  booking-service/        Réservations et historique
  availability-service/   Agenda et notifications
  review-service/         Avis et réclamations
  payment-service/        Paiements, remboursements et PDF
Frontend/                 React, Vite et configuration Nginx
Documentation/            Diagrammes et présentation
scripts/demo.py           Vérification du parcours intégré
docker-compose.yml        Services, volumes et réseau
```

Le [guide de démonstration](Documentation/Presentation/Demo_Guide.md) propose un parcours à présenter en cinq minutes. Les [diagrammes UML](Documentation/Diagrams) et la [présentation](Documentation/Presentation) retracent la conception du projet. Certaines illustrations historiques peuvent montrer une version antérieure à la migration H2. Pour les ports et les bases actuels, consulter le [fichier Compose](docker-compose.yml) et les diagrammes ci-dessus.

## Dépannage

| Symptôme | Vérification |
|---|---|
| Le moteur Docker est inaccessible | Démarrer Docker Desktop et vérifier `docker info`. |
| Un port est occupé | Arrêter l’autre pile qui utilise le port. Vérifier aussi les ports des bases et des consoles. |
| La Gateway répond 500 ou 503 au démarrage | Vérifier les six inscriptions dans Eureka. Attendre la synchronisation du registre puis réessayer. |
| Le formulaire ne propose aucun créneau | Ajouter un créneau futur avec le compte du professionnel de l’offre. Vérifier son approbation. |
| Erreur 401 ou 403 | Se reconnecter avec le bon rôle. Vérifier la propriété de l’offre ou de la réservation. |
| La liste ne correspond pas à celle d’un autre PC | Chaque installation possède ses propres volumes. Un clone Git ne synchronise pas les données. |

```bash
docker compose logs --tail=100 api-gateway booking-service availability-service
docker compose logs --tail=100 keycloak catalogue-service review-service payment-service
docker compose stop
docker compose start
```

Pour reconstruire après modification, relancer `docker compose up -d --build`. Les volumes nommés conservent PostgreSQL, les deux instances MySQL, MongoDB et Keycloak. **Éviter `docker compose down -v`**, qui supprime les volumes de la pile. Keycloak importe le realm à sa première création. Modifier le JSON ne remplace pas automatiquement un realm déjà présent.

> **Portée de sécurité** — Environnement pédagogique local. Les ports publiés sont liés à la boucle locale. Keycloak fonctionne en mode développement, les identifiants sont connus et les services internes sont accessibles pour le diagnostic. Avant toute exposition réseau, remplacer ces accès, restreindre les ports, configurer TLS et revoir les autorisations de chaque service.
