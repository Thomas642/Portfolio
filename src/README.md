# Sources de la baie 3D

`rack3d.js` (scène Three.js) et `rack3d-entry.js` (contenu FR/EN, interface) sont compilés
en un seul fichier, `assets/rack3d.js`, chargé en différé par l'accueil.

```sh
npm install three esbuild
npx esbuild src/rack3d-entry.js --bundle --minify --format=esm --target=es2020 \
  --legal-comments=eof --outfile=assets/rack3d.js
```

Three.js est distribué sous licence MIT (mention conservée en fin de `assets/rack3d.js`).
Sans WebGL, la page garde la baie dessinée en CSS.
