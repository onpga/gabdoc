# GabDoc — Architecture MVP

## Fonctionnel

- Patients : recherche praticien (ville, spécialité, cabinet / vidéo), réservation créneau, notifications confirmation et rappels.
- Praticiens : durée de consultation paramétrée (15/20/30 min), agenda, téléconsultation.
- Vidéo : **LiveKit** self-host ; accès via JWT limité à la fenêtre du RDV.

## Technique

| Composant | Stack |
|-----------|--------|
| Mobile | Kotlin, Jetpack Compose, Material 3, Retrofit, Hilt, Firebase FCM (à brancher) |
| API | NestJS, Prisma, PostgreSQL, JWT |
| Vidéo | LiveKit server (Docker), tokens `livekit-server-sdk` |
| Rappels | Redis + worker (phase 2) ; structure `NotificationLog` en place |

## Flux visio

1. RDV `CONFIRMED` avec `type = VIDEO` → `roomName` dérivé de l’id RDV.
2. `GET /appointments/:id/video-token` → JWT LiveKit (exp = `endsAt` + 2 min).
3. Client Android `livekit-android` se connecte à `ws://<host>:7880`.

## Fuseau

`Africa/Libreville` pour affichage et planification des rappels.