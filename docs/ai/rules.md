# Règles d'ingénierie — Plateforme Téléconsultation (MVP Pré-Seed)

## Périmètre & exclusions strictes
- INCLURE : comptes dissociés (Patient / Praticien), catalogue & recherche avec autocomplétion, fiche praticien & créneaux, prise/report/annulation RDV, profils proches (patient), agenda/blocages/validation RDV (praticien), historique & compte rendu simple, état visio (`visio-now` / fenêtre horaire) + LiveKit, notifications in-app/push de base, données démo propres, page statut/version.
- EXCLURE POUR L'INSTANT : paiement mobile (Mobile Money), SMS, conformité réglementaire santé lourde / HDS / audit avancé.
- LOCALISATION : non bloquante. Ne jamais exiger GPS ni carte obligatoire pour chercher ou réserver ; garder un champ texte libre/optionnel (ville/quartier) non filtrant par défaut.

## Architecture & séparation des rôles
- Dissociation stricte `PATIENT` vs `PRACTITIONER` (et `ADMIN` si présent) côté BDD, auth/JWT, middlewares API et routing mobile/web.
- Un token `PATIENT` ne doit jamais accéder aux endpoints de gestion d'agenda, validation ou blocage `PRACTITIONER` (403 Forbidden).
- Contrats API uniformes : validation stricte des payloads, codes HTTP cohérents (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `422`), messages d'erreur explicites sans fuite stacktrace.

## Anti-régression & qualité
- Interdiction de laisser des stubs (`TODO`, `FIXME`, mocks silencieux en prod) sur les parcours critiques.
- Préserver l'intégration LiveKit existante (génération de token, fenêtre temporelle, gestion micro/caméra, bouton « Activer le son »).
- Toute modification API doit être accompagnée de tests automatisés exécutables et d'un nettoyage des données de test.

## Design System APK (inspiré Doctolib × DabaDoc, en mieux)
- Esthétique médicale claire : surfaces blanches/neutres très lisibles, hiérarchie typo nette, accent unique fort, espacements généreux.
- Recherche sticky avec autocomplétion instantanée (insensible à la casse et aux accents, recherche par nom, spécialité, motif, mot-clé), historique récent, chips de filtre rapide (ex. « Dispo visio »).
- États complets obligatoires : skeleton loaders, empty states actionnables, erreurs réseau récupérables, confirmation avant annulation.