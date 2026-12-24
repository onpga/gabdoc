# Scénarios de Tests API & UX/UI — MVP Robuste (Web + APK)

## Prérequis & règles d'exécution
- Base URL : `/api/v1` (environnement local ou staging isolé, jamais en prod avec des données réelles).
- Format de réponse attendu : enveloppe homogène (`data`, `meta`, `error: { code, message, details }`).
- Cycle de test : créer des comptes isolés (`patientA`, `patientB`, `prac1`, `prac2`), exécuter les tests, puis nettoyer (teardown) toutes les données créées.
- Aucun test ne doit dépendre d'un GPS ou d'un filtre de localisation.
- Fuseau de référence métier : `Africa/Libreville` (UTC+1), dates persistées en UTC.

---

## 1. Auth & dissociation stricte des rôles (RBAC)
| ID | Type | Action / Requête | Résultat attendu |
|---|---|---|---|
| **T01** | Fonctionnel | Login `patientA` et login `prac1` avec identifiants valides | `200`, tokens distincts avec claims/rôles explicites (`PATIENT` vs `PRACTITIONER`) |
| **T02** | Sécurité | Login avec mauvais mot de passe ou compte inexistant | `401`, message générique (pas d'indice sur l'existence de l'email) |
| **T03** | Sécurité | Requête protégée sans token / token expiré / token altéré | `401 Unauthorized` |
| **T04** | RBAC | `patientA` tente une action praticien (bloquer créneau, valider/refuser RDV, changer durée 15/20 min) | `403 Forbidden`, aucune mutation en BDD |
| **T05** | RBAC | `prac1` tente d'accéder aux données privées d'un RDV de `prac2` (ou `patientA` aux RDV de `patientB`) | `403 Forbidden` (ou `404` sécurisé) |

---

## 2. Recherche & autocomplétion (sans localisation)
| ID | Type | Action / Requête | Résultat attendu |
|---|---|---|---|
| **T06** | Fonctionnel | Autocomplétion insensible à la casse et aux accents (`"pediatre"`, `"Gynéco"`, `"dr martin"`) | `200`, résultats pertinents sans aucun paramètre géographique |
| **T07** | Limite | Requête vide, 1 caractère, espaces multiples ou caractères spéciaux (`"   "`, `"<script>"`, `"%'_"`) | `200` (liste vide ou filtrée proprement), jamais de `500` ni d'erreur SQL |
| **T08** | Fonctionnel | Filtrage rapide (`visioAvailable=true`, spécialité) combiné au texte libre | `200`, résultats cohérents et ordonnés |

---

## 3. Calendrier, créneaux, validation praticien & vraies heures
| ID | Type | Action / Requête | Résultat attendu |
|---|---|---|---|
| **T09** | Fonctionnel | Lecture des disponibilités de `prac1` sur une plage de dates (calendrier visuel) | `200`, créneaux formatés avec durée (`15` ou `20` min) et statut (`available`, `booked`, `blocked`, `pending`) |
| **T10** | Intégration | `patientA` réserve un créneau libre chez `prac1` (mode direct) | `201`, RDV visible dans « Mes RDV » (`patientA`) et dans l'agenda (`prac1`) |
| **T11** | Concurrence | `patientA` et `patientB` réservent **simultanément** le même créneau | 1 seul succès (`201`), 1 refus (`409 Conflict`), zéro doublon en BDD |
| **T12** | Limite | Réservation sur un créneau passé, bloqué par `prac1` ou inexistant | `400` / `409` / `404` explicite |
| **T13** | Intégration | Annulation ou report d'un RDV par `patientA` ou `prac1` | `200`, statut mis à jour, créneau libéré si éligible, historique conservé |
| **T26** | Validation | `patientA` demande un RDV sur un créneau soumis à validation praticien | `201`, statut `PENDING` ; visible dans « À valider » côté `prac1`, **non joinable** en visio |
| **T27** | Validation | `prac1` accepte un RDV `PENDING` ; sur un second RDV `PENDING`, `prac1` refuse | Accepté → `CONFIRMED` ; Refusé → `REJECTED` et créneau automatiquement libéré |
| **T28** | Temps réel | Simulation sur **vraies heures** (`Africa/Libreville`) : avant ouverture, dans la fenêtre (ex. T-5 min), après T+15/20 min | Zéro décalage UTC/+1, refus avant l'heure, accès autorisé dans la fenêtre réelle, avertissement non coupant après T+15/20 min |
| **T29** | Limite | Expiration d'un RDV `PENDING` non validé avant l'heure prévue | Statut `EXPIRED`, créneau libéré ou fermé proprement, aucune room LiveKit créée |

---

## 4. Documents (seed + upload bidirectionnel)
| ID | Type | Action / Requête | Résultat attendu |
|---|---|---|---|
| **T14** | Seed | Lecture des documents d'un compte patient démo seedé | `200`, liste non vide avec métadonnées valides (nom, type, date, accès) |
| **T15** | Intégration | Upload d'un document valide par `patientA` sur un RDV avec `prac1` | `201`, visible par `patientA` et `prac1` |
| **T16** | Intégration | Upload d'un document valide par `prac1` sur le même RDV | `201`, visible par `prac1` et `patientA` |
| **T17** | Sécurité | `patientB` ou `prac2` tente de lire/télécharger/supprimer un document du RDV `patientA` ↔ `prac1` | `403 Forbidden` |
| **T18** | Limite | Upload d'un fichier trop lourd ou d'un format interdit (`.exe`, etc.) | `400` / `413` / `415` explicite, fichier non stocké |

---

## 5. Téléconsultation LiveKit (15 / 20 min, sans coupure brutale)
| ID | Type | Action / Requête | Résultat attendu |
|---|---|---|---|
| **T19** | Fonctionnel | Création/paramétrage d'un RDV visio avec `durationMinutes: 15` puis `20` | `201`/`200`, durée persistée et identique côté Web et APK |
| **T20** | Limite | Demande de token LiveKit hors fenêtre horaire (non ouvert / expiré) | Refus contrôlé (`403` / `409` / `422`) avec code explicite |
| **T21** | Intégration | Demande de token LiveKit dans la fenêtre (`visio-now` ou créneau ouvert) par `patientA` et `prac1` | `200`, 2 tokens valides distincts pour la même room |
| **T22** | Sécurité | `patientB` ou `prac2` demande un token LiveKit pour la room `patientA` ↔ `prac1` | `403 Forbidden` |
| **T23** | Fonctionnel | Échéance des 15 ou 20 min atteinte | État d'avertissement / créneau écoulé **sans** coupure brutale ; actions *Prolonger* ou *Terminer* disponibles |

---

## 6. Résilience & contrats API
| ID | Type | Action / Requête | Résultat attendu |
|---|---|---|---|
| **T24** | Résilience | Payload JSON malformé ou champs obligatoires manquants | `400` / `422` avec `error.details`, aucune stacktrace exposée |
| **T25** | Santé | Appel `GET /api/v1/health` (ou statut/version) | `200`, version API/build retournée |

---

## 7. Design moderne pro, Ultra UX & nouveautés utiles (Web + APK)
| ID | Type | Scénario d'audit UX / UI | Critère d'acceptation |
|---|---|---|---|
| **U01** | Cohérence | Navigation & design system partagés Web ↔ APK | Même hiérarchie typo, tokens couleur médicaux sobres, repères de menu identiques, séparation claire Patient / Praticien |
| **U02** | Calendrier | Calendrier visuel / photo praticien | Avatars nets, bandeaux jours lisibles, pastilles `15`/`20 min`, distinction claire libre / `PENDING` / complet |
| **U03** | Recherche | Autocomplétion & micro-interactions | Suggestions instantanées, chips « Dispo visio » / « Validation rapide », historique récent effaçable, zéro saut de mise en page |
| **U04** | États & résilience | Skeleton loaders, empty states, erreurs & confirmations | Aucun écran blanc ni texte brut ; modal de confirmation avant annulation/refus ; bannière hors ligne propre |
| **U05** | Nouveautés MVP | « Préparer ma visio » + bandeau fin de créneau | Checklist rapide micro/caméra/son avant entrée, timer discret `15`/`20 min`, alerte douce non bloquante à l'échéance (sans `disconnect()` sec), raccourci ajout document pendant/après séance |

---

## Critère de validation (« Go »)
- **100 % PASS** sur T01–T29 et T24–T25, plus revue visuelle validée sur U01–U05.
- Aucun `500` non géré dans les logs serveur pendant toute la campagne.
- Rejouable en une seule commande documentée dans le rapport final.