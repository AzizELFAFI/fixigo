# FixiGo · Avis et réclamations

Cette démonstration autonome utilise Spring Boot, React, MongoDB et Keycloak. Docker Desktop avec Compose suffit. Le projet Symfony à la racine reste indépendant.

## Démarrage depuis un nouveau dossier

```sh
git clone --single-branch --branch review-service https://github.com/AzizELFAFI/fixigo.git fixigo-review
cd fixigo-review/review-service
docker compose up -d --build
docker compose ps
```

Ouvrir [l’espace client](http://127.0.0.1:15174). Choisir une intervention, sélectionner une note et publier un commentaire. Chaque intervention accepte un seul avis. Dans **Réclamations**, saisir un objet et une description. Passer à **Administration** dans le menu en haut pour répondre et changer le statut. Revenir à l’espace client pour lire la réponse.

[Mongo Express](http://127.0.0.1:18082) permet de consulter la base **review_db** en lecture seule avec le compte **review** et le mot de passe **review-demo**. Les collections **reviews** et **complaints** se remplissent lors des écritures. Les données restent sur la machine dans le volume Docker du projet. Pour arrêter la démonstration en conservant les données, lancer `docker compose down` dans ce dossier.

## Périmètre local

Le profil Spring **demo** propose six interventions fictives terminées au client de démonstration. Le client Feign interroge le contrôleur local de démonstration. Eureka et les consommateurs RabbitMQ sont désactivés dans ce profil. Les requêtes d’avis et de réclamations passent par l’API Spring et utilisent MongoDB. Nginx relaie les requêtes vers l’API et le serveur d’identité internes.

Le sélecteur de rôle utilise deux comptes Keycloak de démonstration publics et partagés. Toute personne ayant accès à cette interface peut choisir le rôle administrateur. Réserver cette configuration à un poste local, sans données personnelles ni exposition réseau. Ne pas utiliser ces identifiants en production.

## Test d’intégration facultatif

Avec Node.js 20 ou plus récent, lancer `node demo/check.mjs` après le démarrage. Le test crée un avis et une réclamation marqués [Démo], puis résout la réclamation. Il vérifie également la validation des notes, le refus des doublons et les autorisations. Chaque exécution consomme une intervention disponible. Les données de test restent visibles dans l’interface.
