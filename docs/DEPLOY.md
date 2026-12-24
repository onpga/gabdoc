# Déploiement Railway (GabDoc)

**Pas de `railway.toml`** — configuration uniquement dans le dashboard Railway.

## Coût (éviter la surfacturation)

| À faire | À éviter |
|---------|----------|
| **1 service** `gabdoc-api` (Dockerfile dans `backend/`) | LiveKit, Redis, cron en services séparés pour l’instant |
| **1 PostgreSQL** Railway (`DATABASE_URL` liée au service API) | Health check Railway qui interroge `/health` en boucle |
| **1** replica | Redéploiements automatiques inutiles |

La visio (LiveKit) reste hors Railway pour le MVP déployé ; l’API + RDV cabinet + tokens fonctionnent sans serveur média.

## Fichiers

- `backend/Dockerfile` — inspiré MIRACLE (Node 20) + entrypoint type GestionRH `api-employe`
- **Pas** de `HEALTHCHECK` Docker (contrairement à OBR `mcp-server`) pour ne pas rallonger / stabiliser lentement le deploy
- `GET /health` reste disponible pour **test manuel** dans le navigateur

## Dashboard Railway

1. Créer un **nouveau service** (nouveau projet recommandé : « GabDoc »).
2. Source : repo ou `railway up` depuis `backend/`.
3. **Root directory** : `backend` si le repo est la racine GabDoc.
4. Ajouter **PostgreSQL** au projet et lier `DATABASE_URL` au service API.
5. Variables :
   - `JWT_SECRET` (secret long)
   - `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_URL` (optionnel)
6. **Ne pas** renseigner de « Healthcheck Path » dans les settings du service.
7. Tester : `https://<service>.up.railway.app/health`

## Seed (une fois)

Depuis votre PC, après le premier deploy :

```powershell
cd backend
railway link
railway run npm run seed
```

## CLI — déploiement ponctuel

```powershell
cd backend
railway link
railway add --database postgres
railway variables set JWT_SECRET="changez-moi"
railway up --detach
```