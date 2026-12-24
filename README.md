# GabDoc

MVP de prise de rendez-vous et téléconsultation (Gabon) — Android + API + **LiveKit** (self-host).

## Prérequis

- Docker Desktop
- Node.js 20+
- JDK 17+ (pour l’app Android)
- Android Studio (build APK)

## Tests API (production)

```bash
cd backend && npm run test:api
```

Page install (après build APK) : https://gabdoc-api-production.up.railway.app/install

## Démarrage rapide

```bash
# Infra : PostgreSQL, Redis, LiveKit
docker compose up -d

# API
cd backend
cp .env.example .env
npm install
npx prisma migrate dev
npm run seed
npm run start:dev
```

- API : http://localhost:3000
- LiveKit : ws://localhost:7880 (clés dans `livekit.yaml` / `.env`)

## Comptes démo (seed)

| Rôle | Email | Mot de passe |
|------|--------|----------------|
| Patient | patient.demo@gabdoc.ga | Demo1234! |
| Praticien | dr.mba@gabdoc.ga | Demo1234! |

## App Android

Ouvrir `mobile-android/` dans Android Studio, configurer `local.properties`, lancer sur émulateur ou appareil.

Voir `docs/ARCHITECTURE.md` pour le détail fonctionnel et technique.

## Déploiement Railway

**En attente de vos tests API locaux** — pas de config Railway dans ce repo pour l’instant (`docs/DEPLOY.md`).

## APK Android

```powershell
cd mobile-android\scripts
.\build_apk.ps1
```

Icônes : `python mobile-android/scripts/generate_android_launcher_icons.py` (logo dans `mobile-android/assets/logo.png`).