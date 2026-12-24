# Icône GabDoc

- **Icône launcher (carrée)** : `app-gabdoc/assets/gabdoc_icon.jpg`
- **Logo page install / in-app** : `app-gabdoc/assets/gabdoc_logo.jpg` → `backend/public/gabdoc_logo.jpg`

Avant le **prochain** build APK :

```powershell
cd app-gabdoc\scripts
.\setup_android.ps1   # si android absent
python prepare_launcher_icons.py
.\build_release.ps1   # nettoie l'espace disque si < 4 Go, puis build (une seule commande)
```

Pas de rebuild fait tant que d’autres modifs sont prévues.