# Ombicity

Jeu perso en pixel art, vue de dessus 3/4, en paysage (iPhone / PWA). On se balade dans une ville avec des **Ombis**,
des figurines-jouets originales (grosse tête ronde, yeux en points, sourire, mains en C), et on peut créer toutes les combinaisons.

- **Jouer** : ouvrir la page GitHub Pages, puis sur iPhone « Partager → Sur l'écran d'accueil » pour l'avoir en plein écran.
- **Commandes** : joystick (moitié gauche de l'écran), bouton A (parler, entrer dans L'Atelier). Clavier : flèches/ZQSD, E, Maj.
- **Créer** : menu ☰ → Créer mon Ombi, ou bouton A devant **L'Atelier**. 16 coiffures × 12 couleurs, 9 barbes, 12 chapeaux,
  6 visages, 11 hauts, couleurs libres. Collection sauvegardée dans le navigateur.
- **But** : trouver les 75 pièces, parler aux 40 habitants, collectionner les Ombis. Cycle jour/nuit (une journée = 8 min).

## Comment c'est fait
- `src/figure.js` : chaque Ombi est un petit modèle 3D (champs de distance) rendu en pixel art. Les 8 directions et la marche
  sont donc toujours cohérentes, pour n'importe quelle combinaison de pièces.
- `src/world.js` : sol, routes, bâtiments et décor dessinés par code.
- `tools/pixellab/generate.mjs` : génère des Ombis avec PixelLab (8 directions + marche) à partir d'une image de référence
  rendue par le jeu. Les modèles sont décrits dans `tools/pixellab/ombis.json`. Les modèles générés apparaissent dans l'onglet « PixelLab » du créateur.

```bash
export PIXELLAB_API_KEY=...            # clé : https://pixellab.ai/account
node tools/pixellab/generate.mjs --balance
node tools/pixellab/generate.mjs pompier chef
node tools/pixellab/generate.mjs --all
```

Test local : `python3 -m http.server` puis http://localhost:8000. Aperçu des figurines : `tools/preview.html`.
Paramètres de debug : `?x=45&y=26` (position en tuiles), `?t=0.9` (heure), `?ui=creator`.
