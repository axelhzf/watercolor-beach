# Benijo

**[See it paint itself](https://axelhzf.github.io/watercolor-beach/)**

Playa de Benijo, Tenerife, as a living print in the manner of shin-hanga. One page, one beach, three ways of painting it in the browser.

| Folder | How it paints |
| --- | --- |
| `1-shader` | Raw WebGL2. Every shape is a distance function; no models, no image files. |
| `2-model` | Rocks sculpted in Blender by script, flattened into tones and ink with Three.js. |
| `3-pigment` | A water simulation carrying eight pigments, after Curtis et al., 1997. |
| `site` | The page: scroll moves the camera, the hour and the hand that paints. |
| `shared` | How the page talks to the paintings. |

## Build

```sh
node build.mjs --install   # needs Node 22 and pnpm 10
python3 -m http.server 5190 --directory _site
```

The result in `_site/` uses relative paths, so it works under any address.

## Publish

Push to `main` on GitHub and set **Settings → Pages → Source** to **GitHub Actions**. The workflow in `.github/workflows/pages.yml` does the rest.

## Credits

An original homage; no print was copied. Photographs were used for study only and are not included: [the list of references](reference/CREDITS.md) links to each one. Map data © OpenStreetMap contributors. Typeface: Shippori Mincho B1, SIL Open Font License (`site/public/fonts/OFL.txt`).
