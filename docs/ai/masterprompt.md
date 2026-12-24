# MVP Master Prompt — Socle Robuste (Web + APK Android)

Lis `docs/ai/rules.md` et `docs/ai/testscenarios.md` avant toute modification.
Objectif : livrer un **MVP minimal mais irréprochable sur la robustesse** (pas de sur-ingénierie, pas de paiement mobile, pas de SMS, pas de conformité santé lourde), avec des fondations API pensées pour absorber les futures fonctionnalités **sans casser ni réécrire les endpoints existants**.

## 1. Architecture API durable (anti-réécriture)
- Adopte un versionnage explicite et stable (`/api/v1/...`), des enveloppes de réponse homogènes (`data`, `meta`, `error: { code, message, details }`) et une validation d'entrée stricte.
- Prévois des champs/relations extensibles (ex. métadonnées optionnelles, statuts évolutifs, `beneficiaryId` / `createdBy`, `consultationDurationMinutes` ∈ `{15, 20}`) afin que les phases 2–3 ajoutent des modules sans modifier les contrats existants.
- **Dissociation stricte Patient vs Praticien** :
  - Identités, tokens/claims, middlewares RBAC et espaces dédiés séparés (`PATIENT`, `PRACTITIONER` ; blocage `403` systématique sur les routes croisées).
  - Un même compte ne doit pas mélanger silencieusement les droits RDV/agenda/documents.

## 2. Recherche réellement fonctionnelle (sans localisation)
- Aucune dépendance au GPS, à la carte ou à un filtre géographique obligatoire.
- Autocomplétion fiable et rapide : insensible à la casse et aux accents (`pediatre` ↔ `pédiatre`, `gyneco` ↔ `gynécologue`), recherche sur nom, spécialité, motif de consultation et mot-clé, historique récent, états vide et erreur propres.

## 3. Cohérence Design & UX (Web + APK Android, Doctolib × DabaDoc+)
- Un seul langage visuel partagé entre Web et Android : hiérarchie typographique nette, palette médicale sobre, cartes aérées, navigation/menu cohérent (mêmes repères et libellés clés).
- **Calendrier visuel / photo** : sélection de créneaux claire (bandeau jours + créneaux lisibles, visuels/avatars praticiens soignés, état indisponible/complet explicite, gestion des conflits de réservation en `409`).
- Zéro écran cassé : skeleton loaders, messages d'erreur exploitables, confirmations explicites avant annulation/report.

## 4. Documents (seed + upload des 2 côtés)
- Jeu de seed réaliste (documents patient de démonstration + pièces/notes associées aux RDV démo).
- Upload fonctionnel **côté Patient** et **côté Praticien** (formats courants, taille contrôlée, association au bon RDV/dossier, contrôle d'accès strict pour qu'un tiers ne lise pas le fichier).

## 5. Téléconsultation LiveKit « coriace » (Web + APK)
- Fonctionnelle sur Web et APK Android (tokens, permissions caméra/micro, gestion reconnexion réseau, bouton d'activation audio explicite).
- **Durée paramétrable (15 ou 20 minutes)** configurée au niveau du créneau / praticien.
- **Pas de coupure automatique brutale à la fin du timer** :
  - À l'approche de la fin (ex. T-2 min), afficher un avertissement visuel/sonore non bloquant.
  - À l'échéance, passer en état « créneau écoulé » avec choix explicite (ex. *Continuer / Prolonger* ou *Terminer la consultation*), jamais un `disconnect()` sec surprise.

## 6. Ordre d'exécution obligatoire & preuve par tests
1. **Audit** : cartographier routes `/api/v1`, guards, écrans Web/APK et points LiveKit existants.
2. **API & RBAC** : verrouiller rôles, recherche, créneaux (15/20 min), documents + seed, endpoints LiveKit.
3. **UI Web + APK** : harmoniser menu, calendrier visuel, autocomplétion, upload bidirectionnel, UX LiveKit (avertissement fin sans coupure sèche).
4. **Tests & validation** : écrire et exécuter les tests fonctionnels et d'intégration de `docs/ai/testscenarios.md` (auth/RBAC, recherche sans géo, anti-doublon `409`, documents Patient/Praticien, LiveKit 15/20 min + fin non coupante) avec seed/cleanup isolé.
5. **Compte rendu** : lister PASS/FAIL, endpoints ajoutés/conservés, risques résiduels et commandes de rejeu.