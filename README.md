# FixiGo · Catalogue de services

Version autonome du catalogue FixiGo. Cette branche réunit le service Spring Boot, le frontend React, MySQL, Keycloak et Adminer. Elle peut fonctionner en même temps que le projet intégré.

## Démarrage

Avec Docker Desktop en mode conteneurs Linux et Git, exécuter dans un dossier libre

```sh
git clone --branch category-service --single-branch https://github.com/AzizELFAFI/fixigo.git fixigo-catalogue
cd fixigo-catalogue
docker compose up -d --build
docker compose ps
```

Ouvrir **[FixiGo](http://localhost:5274)** une fois le service catalogue en bonne santé. Utiliser exactement localhost pour les redirections de connexion. Au premier lancement, attendre également la fin de l’import Keycloak.

## Utilisation

La recherche publique couvre le titre, la description et le nom de l’artisan. Saisir une ville ou choisir une catégorie, puis cliquer sur **Filtrer**. Le tri par prix et les détails fonctionnent sans compte.

Cliquer sur **Connexion** pour utiliser Keycloak (OpenID Connect avec PKCE). Mot de passe des six comptes de démonstration : `DemoFixigo26!`.

| Compte | Accès |
|---|---|
| client1 | Catalogue et détails des prestations |
| artisan1 | Karim Plombier |
| artisan2 | Sami Électricien |
| artisan3 | Leila Ménage |
| artisan4 | Nour Clim |
| admin1 | Administration des catégories, approbation des artisans et gestion de l’ensemble des offres |

Dans **Espace Artisan**, chaque artisan gère ses propres offres. Le serveur vérifie l’identité et l’approbation avant la création. Les catégories utilisées par une offre ne peuvent pas être supprimées.

## Données et interfaces locales

- [Adminer](http://localhost:8282/?server=mysql&username=catalogue&db=catalogue_db) · MySQL, serveur `mysql`, base `catalogue_db`, utilisateur `catalogue`, mot de passe `catalogue_demo`. Depuis un outil externe, utiliser le port 3316 sur localhost.
- [Swagger UI](http://localhost:8286/swagger-ui/index.html) · API Spring Boot sur le port 8286.
- [Keycloak](http://localhost:8281/admin/) · realm FixiGo, console locale `admin` / `keycloak_demo`. L’import se trouve dans `auth/FixiGo-realm.json`.
- [État du catalogue](http://localhost:8286/actuator/health) · vérifier le statut UP.

Les tables sont créées par JPA. DataSeeder initialise cinq catégories, quatre professionnels et six offres dans une base vide. Les identifiants sont générés pour cette installation. Les volumes MySQL et Keycloak restent indépendants du projet complet. Aucun fichier de données privé n’est nécessaire.

Pour arrêter puis relancer sans réinitialiser les données, utiliser `docker compose stop` puis `docker compose start`. Les comptes et mots de passe sont réservés à une démonstration locale. Ne pas exposer cette configuration sur Internet.

## Vérifications

Avec Python 3 et les conteneurs démarrés, exécuter `python smoke_test.py`. Ce test vérifie la connexion des comptes de démonstration, les filtres, les autorisations et les changements d’une catégorie et d’une offre temporaires. Il utilise le flux direct Keycloak uniquement pour le test local.

Les opérations de réservation, les avis, les paiements et l’agenda relèvent des autres services et ne font pas partie de cette branche.
