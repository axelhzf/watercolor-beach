# Watercolor Beach: shared brief

A living shin-hanga painting of Playa de Benijo (Tenerife), in the browser. It paints itself, then stays alive.
Three independent versions of the SAME picture are built with different techniques, then compared.

**Success:** a paused frame looks like a print you would hang on a wall; motion looks like paint and water.
**Failure:** looks like a game with a paper texture, like toon shading, like a smooth vector illustration or
gradient wallpaper, or like a generic Japanese scene that is not Benijo.

## Look at these first (reference/photos)

- `Benijo_series_17.jpg`, `Benijo_hondartza.jpg`, `Benijo_III.jpg`: THE VIEW (cliff, ridge, rock, companion, sand)
- `Benijo_series_13.jpg`, `Benijo_series_15.jpg`: best rock silhouette from this side, wet sand and tide line
- `Playa_De_Benijo_205912187.jpg`: rock at dusk, violet and rose light
- `Playa_de_Benijo_Tenerife.jpg`, `Benijo_I.jpg`: rock texture and volume (from OTHER sides, so not the outline)
- `Benijo_Beach_140941595.jpg`: reflections and ripples in wet sand (different rock)

Study only: do not trace a photo, copy its framing, or use it as a texture. Never copy an existing print.

## Composition

Horizontal 3:2 image inside unpainted washi margins. Coordinates: u 0..1 left to right, v 0..1 BOTTOM to top.
Look direction: west-northwest, into a midsummer sunset. The rock is enlarged against reality on purpose.

| Element | Where | Notes |
|---|---|---|
| Horizon | v = 0.42 | dead level |
| Roque de Benijo (hero) | base from u 0.50 to 0.77 at the waterline, summit v 0.72 | BROADER THAN TALL: in final pixels, width is 1.35x height. See below |
| Companion rock | u 0.81 to 0.92, summit v 0.50 | low, asymmetric: peak left of its centre, long slope to the right |
| Near cliff | from v 0.72 at u 0 falling to the shore at u 0.20 | dark, steep, gullied, uneven; boulders at its foot |
| Far Anaga ridge | u 0.08 to 0.42, highest about v 0.57 near u 0.20 | jagged, one pointed tooth, falls steadily to the sea at the right; pale blue-violet; one or two layers |
| Sun | u 0.455, sinking to v 0.42 at dusk | between the ridge's end and the rock; its path lies broken on the sea |
| Low rocks | a few around u 0.30 to 0.50, v 0.38 to 0.41 | small, dark, irregular |
| Sea | v 0.42 down to about 0.27 | three or four long uneven breaker lines |
| Tide line | sweeps from u 0.18, v 0.33 to u 1.0, v 0.10 | one elegant S-curve edged with foam |
| Wet black sand | below the tide line | mirrors sky and hero rock; drier and matte at lower left |
| Foreground boulder | u 0.14 to 0.24, v 0.08 to 0.16 | half sunk, with a small pool; balances the hero |
| Seal and title | lower right margin or corner | ORIGINAL design: katakana ベニホ. No real artist's or publisher's signature or seal |

**Hero rock outline, left to right.** Get this right or it is not Benijo:
1. Low skirt of rubble rising steeply.
2. Left tower: broad block to about 70% of full height, its top broken into 2 or 3 stubby teeth.
3. A deep, narrow V notch between the towers, down to about 40% of full height.
4. Right tower: taller, tapering in rough steps to a narrow neck, topped by a small knob like a chess piece (100%).
5. Right side falls nearly vertical with bulges, then a short skirt.
Proportions (measured from photos 13, 15, 17, where width is 1.3 to 1.7x height): the left tower is about as
wide as the right one, and both are stout. The right tower stays thick to about 75% of its height, then steps in
quickly to the neck. Not a slender spire, not a gothic pinnacle.
Asymmetric and craggy: vertical fissures, never smooth, never a cone, never mirrored.

## Style: shin-hanga

- Pigments: indigo, Prussian blue, salmon, gold, warm grey, sumi black, moss, violet. Never neon.
- Tones simplified to 3 to 5 soft steps per object. Rich darks with colour in them, never dead black.
- Bokashi: long hand-wiped gradients, strongest as a dark band at the top of the sky.
- Contours: dark coloured line of varying weight with dry breaks, mostly on near things; far ridge has almost none.
- Foam, mist, highlights are mostly unpainted paper. Leave things out.
- Washi fibres, faint baren marks (suji-zuri), speckle (goma-zuri), pigment pooling at wash edges, slight
  misregistration. All fixed to the paper, and subtle: seen up close, felt from afar.

## Behaviour

- **Opening, 40 s:** damp blank paper, key lines, sky, ridge and cliff, rock, sea and sand, seal last. Pigment
  spreads with wet irregular fronts, not fades or linear wipes.
- **Day cycle, 240 s**, `t` wraps: 0 gold, 0.25 salmon dusk (sun touching the sea), 0.5 blue hour,
  0.75 moonlit night (moon's own light path, few stars), then a pale dawn returning to gold.
- **Always:** tide advancing and retreating, sand drying behind it, breakers, drifting mist, 3 to 5 shearwaters
  gliding low, barely perceptible parallax drift.
- **Touch or drag:** clear water makes the pigment bloom there, then dry.
- **Controls:** small, fade when idle, keyboard accessible: replay, time of day, save PNG.
- **prefers-reduced-motion:** finished painting, no intro, minimal movement.
- Upright phone: whole print stays visible and well placed. A dedicated vertical composition comes later.
- Not included: sound, free camera, photo textures, generated images, analytics, network requests, web fonts.

## Contract (needed for identical captures and compare.html)

- URL: `?t=0..1` holds the time of day; `?seed=n`; `?skipIntro`; `?intro=seconds` freezes the opening at that second;
  `?still` freezes animation at a fixed deterministic moment; `?ui=0` hides controls.
- `window.__ready = true` once a finished frame for the requested state is on screen.
- `window.__fps`: rolling average frame rate.
- Listens for `postMessage({type:'benijo:time', t})` and holds that time of day (`t:null` resumes the cycle).
- `preserveDrawingBuffer` or an explicit render makes PNG saving work.

## Engineering

- Standalone Vite + TypeScript, WebGL2, pnpm. No React. Flat `src/`, no index or barrel files.
- Relative `base: './'` so the static build works from any folder.
- Target 60 fps at 1440x960 on an Apple M2 with 8 GB; cap device pixel ratio and scale quality down if slow.
- Handle lost WebGL context and missing float targets with a readable message, not a blank page.
