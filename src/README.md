# Sources des vues 3D

Deux fichiers compilés, chargés en différé :

- `assets/rack3d.js` (accueil et visite guidée) : `rack3d.js` (baie Three.js) et `rack3d-entry.js` (contenu FR/EN, interface).
- `assets/scene3d.js` (pages de projets) : `scene3d.js` (moteur commun : nœuds, liaisons, paquets animés),
  `scenes.js` (les six scènes, textes FR/EN) et `scenes-entry.js` (interface ajoutée au-dessus du schéma 2D).

```sh
npm install three esbuild
npx esbuild src/rack3d-entry.js --bundle --minify --format=esm --target=es2020 \
  --legal-comments=eof --outfile=assets/rack3d.js
npx esbuild src/scenes-entry.js --bundle --minify --format=esm --target=es2020 \
  --legal-comments=eof --outfile=assets/scene3d.js
```

Three.js est distribué sous licence MIT (mention conservée en fin de chaque fichier compilé).
Sans WebGL, ou avec « réduire les animations », les pages gardent la baie CSS et les schémas 2D.
Le schéma 2D reste lisible par les lecteurs d'écran et s'affiche à l'impression.
