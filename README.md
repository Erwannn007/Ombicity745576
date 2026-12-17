# Ombicity

Jeu perso en pixel art isométrique 2:1 (ville dans le même style que Brainless : 4 tons tramés, contour sel-out, grain), en paysage (iPhone / PWA).
On se balade dans une ville avec des **Ombis**, des figurines-jouets (grosse tête ronde, yeux en points, sourire, torse carré, mains en C,
jambes en bloc) dessinées avec PixelLab, et on peut créer toutes les combinaisons.

- **Jouer** : ouvrir la page GitHub Pages, puis sur iPhone « Partager → Sur l'écran d'accueil » pour l'avoir en plein écran.
- **Commandes** : joystick (moitié gauche de l'écran), bouton A (parler, entrer dans L'Atelier). Clavier : flèches/ZQSD, E, Maj.
- **Créer** : menu ☰ → Créer mon Ombi, ou bouton A devant **L'Atelier**. Peau, coiffure, barbe, chapeau, haut, t-shirt, pantalon,
  chaussures, lunettes, chaque pièce dans la couleur qu'on veut. Collection sauvegardée dans le navigateur.
- **But** : trouver les 75 pièces, parler aux 40 habitants, collectionner les Ombis. Cycle jour/nuit (une journée = 8 min).

## Comment c'est fait
- Style : suit le guide `../spritedesign-rules.md` (moteur `src/raster.js` copié tel quel, volumes droits dans `src/solids.js`).
- Ombis : un personnage de base PixelLab (référence de face dessinée par `tools/pixellab/base-ref.mjs` aux proportions de la
  figurine, puis 8 directions + marche) et des **calques d'équipement** PixelLab alignés au pixel (cheveux, barbes, chapeaux,
  hauts…, liste dans `tools/pixellab/catalog.json`). `src/ombis.js` empile les calques et les recolore dans le jeu.
  (`src/figure.js` = l'ancien Ombi en volumes, encore utilisé pour l'icône et `tools/preview.html`.)
- `src/world.js` : plan de la ville ; `src/sprites.js` : sol isométrique, bâtiments, décor et véhicules en volumes.
- Contrôle visuel : `node tools/sprites/figures.mjs` et `node tools/sprites/city.mjs` écrivent des planches PNG dans `tools/sprites/out/`.
- `tools/pixellab/creator.mjs` : la chaîne PixelLab (identifiants dans `creator-state.json`). Pour ajouter une pièce :
  l'écrire dans `catalog.json`, puis

```bash
export PIXELLAB_API_KEY=...                       # clé : https://pixellab.ai/account
node tools/pixellab/creator.mjs --status          # crédits + pièces manquantes
node tools/pixellab/creator.mjs --items           # dessine les pièces manquantes (≈ 6 générations chacune)
node tools/pixellab/creator.mjs --dress --build   # les met sur la marche, puis écrit assets/ombis/
```

Test local : `python3 -m http.server` puis http://localhost:8000. Aperçu des figurines : `tools/preview.html`.
Paramètres de debug : `?x=45&y=26` (position en tuiles), `?t=0.9` (heure), `?ui=creator`.
