# Interactive demo

Four scenes that run on KinShield's real engines (`../js`). Open `index.html` through any static server.

- `phone.min.js` is built from `phone.src.js`: `npm i three esbuild && npx esbuild phone.src.js --bundle --minify --format=iife --global-name=KSPhone --outfile=phone.min.js`
- The look follows Dribbble designs made for the brands Playbit, NavSav, Priora and Crextio. No files from them are used.
- three.js is MIT. Inter, Outfit and Orbitron are SIL Open Font License 1.1. The map outline is by [DataMeet India community](https://github.com/datameet/maps), CC BY 4.0, simplified.
