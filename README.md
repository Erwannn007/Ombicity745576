# Ombicity

Jeu perso en pixel art isométrique 2:1 (ville dans le même style que Brainless : 4 tons tramés, contour sel-out, grain), en paysage (iPhone / PWA).
On se balade dans une ville avec des **Ombis**, des figurines-jouets (grosse tête ronde, yeux en points, sourire, torse carré, mains en C,
jambes en bloc) dessinées avec PixelLab, et on peut créer toutes les combinaisons.

- **Jouer** : ouvrir la page GitHub Pages, puis sur iPhone « Partager → Sur l'écran d'accueil » pour l'avoir en plein écran.
- **Commandes** : joystick (moitié gauche de l'écran), bouton A (parler, entrer dans L'Atelier). Clavier : flèches/ZQSD, E, Maj.
- **Créer** : menu ☰ → Créer mon Ombi, ou bouton A devant **L'Atelier**. Peau, coiffure, barbe, chapeau, haut, t-shirt, pantalon,
  chaussures, lunettes, chaque pièce dans la couleur qu'on veut, et une arme en main (pistolet ou épée). Collection sauvegardée
  dans le navigateur.
- **But** : trouver les 75 pièces, parler aux 40 habitants, collectionner les Ombis. Cycle jour/nuit (une journée = 8 min).

## Comment c'est fait
- Style : suit le guide `../spritedesign-rules.md` (moteur `src/raster.js` copié tel quel, volumes droits dans `src/solids.js`).
- Ombis (grand format) : la base vient de l'image du policier (`tools/pixellab/base-ref-hd.png` : casquette et palette retirées
  par inpainting PixelLab, pantalon passé en gris pour le recolorer à part), tournée en 8 directions + marche, plus 15
  **calques d'équipement** PixelLab alignés au pixel (cheveux, barbes, chapeaux, hauts ; liste dans `creator-state-hd.json`,
  descriptions dans `catalog.json`). `src/ombis.js` empile et recolore les calques ; le jeu dessine les Ombis 3× plus fin que
  la ville (`density` du manifeste). Le petit format (`creator-state.json`, sans `--hd`) n'est plus chargé par le jeu.
  (`src/figure.js` = l'ancien Ombi en volumes, encore utilisé pour l'icône et `tools/preview.html`.)
- Armes (onglet Arme du créateur) : `src/weapons.js` dessine en code un pistolet (gris clair, crosse quadrillée, canon vers
  le sol) et une épée de chevalier (lame argentée, garde et pommeau dorés, tenue bien droite vers l'avant comme le jouet), petits modèles 3D rendus pour chaque direction et
  chaque image de marche, posés dans la main repérée sur la base ; le poing est repassé sur la poignée.
  Labo : `tools/sprites/weapons-lab.html` (serveur local), planche 8 directions × marche.
- `src/world.js` : plan de la ville ; `src/sprites.js` : sol isométrique, bâtiments, décor et véhicules en volumes.
- Contrôle visuel : `node tools/sprites/figures.mjs` et `node tools/sprites/city.mjs` écrivent des planches PNG dans `tools/sprites/out/`.
- `tools/pixellab/creator.mjs` : la chaîne PixelLab (identifiants dans `creator-state.json`). Pour ajouter une pièce :
  l'écrire dans `catalog.json` (et sa clé dans `only` de `creator-state-hd.json`), puis

```bash
export PIXELLAB_API_KEY=...                       # clé : https://pixellab.ai/account
node tools/pixellab/creator.mjs --hd --status     # crédits + pièces manquantes (--hd : grand format)
node tools/pixellab/creator.mjs --hd --items      # dessine les pièces manquantes (≈ 9 générations chacune en grand)
node tools/pixellab/creator.mjs --hd --dress --build  # les met sur la marche (≈ 20 chacune), puis écrit assets/ombis-hd/
```

Test local : `python3 -m http.server` puis http://localhost:8000. Aperçu des figurines : `tools/preview.html`.
Paramètres de debug : `?x=45&y=26` (position en tuiles), `?t=0.9` (heure), `?ui=creator`.
