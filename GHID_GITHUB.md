# Cum pui proiectul pe GitHub și activezi site-ul

## Varianta 1: din browser (fără terminal)

1. Intră pe github.com → **New repository** → nume: `radar-dg-gdu` → **Public** → bifează **nimic** altceva → **Create repository**.
2. Pe pagina repo-ului gol: **uploading an existing file**.
3. Dezarhivează `radar-dg-gdu.zip` pe calculator. Deschide folderul `radar-dg-gdu` și trage **tot conținutul lui** (nu folderul în sine) în pagina GitHub. Așteaptă să se încarce toate fișierele, apoi **Commit changes**.
   - Folderele `.github` și fișierul `docs/.nojekyll` sunt ascunse pe Mac/Windows. Ca să le urci și pe ele, folosește varianta 2 sau activează afișarea fișierelor ascunse.
4. **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / folder `/docs` → Save.**
5. După 1–2 minute site-ul e live la: `https://NUMELE-TAU.github.io/radar-dg-gdu/`

## Varianta 2: din terminal (recomandat)

```bash
cd radar-dg-gdu
git init
git add .
git commit -m "Radar perception in bad weather: simulator, benchmark, website"
git branch -M main
git remote add origin https://github.com/NUMELE-TAU/radar-dg-gdu.git
git push -u origin main
```

Apoi pasul 4 de mai sus (Settings → Pages → `main` / `/docs`).

## Opțional: vocea de introducere (ElevenLabs)

Descarcă audio-ul din ElevenLabs și salvează-l ca `docs/assets/narration.mp3`. Butonul „Listen to the intro” și subtitrările sincronizate apar automat când fișierul există.

## Opțional: copii locale ale imaginilor și ale video-ului

Site-ul folosește deja imaginile și video-ul generate (găzduite online). Dacă vrei copii locale, salvează-le ca:

- `docs/assets/hero.mp4`
- `docs/assets/scenarios/highway-rain.png`, `night-pedestrian.png`, `fog.png`, `snow.png`, `glare.png`, `occluded-child.png`, `tunnel.png`, `parking.png`, `deer.png`

## Verificare

- Tab-ul **Actions** pe GitHub rulează testele (fizică + paritatea rețelei din browser cu PyTorch). Trebuie să apară bife verzi.
- Pe telefon, site-ul merge direct din link.
