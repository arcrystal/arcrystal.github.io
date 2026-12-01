# Site tools

Python 3 and Node 22 or later. There are no packages to install. The browser tools drive the
Google Chrome already on the machine over the DevTools protocol.

| Tool | What it does |
| --- | --- |
| `build_pages.py` | writes every page from `static/site/*.json` and the destination packages: `python3 tools/site/build_pages.py [--only chess] [--check]` |
| `check_pages.py` | structural checks of the generated pages (one `h1`, metadata, every local link resolves, no video or render paths) |
| `contrast.mjs` | WCAG contrast of every text pair in `static/site/styles.json` |
| `resume_pdf.mjs` | prints the résumé page to `resume/Alex-Crystal-Resume.pdf` (US Letter, the page's print styles); run it after editing `resume/content.html`: `node tools/site/resume_pdf.mjs` |
| `og_cards.mjs` | the share cards, `static/og/<page>.jpg`, each drawn by `og/card.html` in its page's style; run it after changing a page's name or line: `node tools/site/og_cards.mjs [id ...]` |
| `perf.mjs` | wheels down the homepage past the last band and reports frame times, style recalculation and layout, on the GPU, with the CPU throttled 4× and on SwiftShader: `node tools/site/perf.mjs [--strict]` |
| `scene_check.mjs` | the WebGL scene headless: screenshots of the hero, the crystal filled with each world, each band, each seam with the meeting line at a quarter, half and three quarters of the screen, and each destination's hero: `node tools/site/scene_check.mjs --out DIR [--only NAME] [--preset nowebgl] [--reduced-motion] [--size 390x844]` |
| `ink_profiles.mjs` | Chess's solid pieces measured from the ink studies their vapor figures are made of: writes `static/site/scene/staunton-ink.js` (outlines, details, registration charts) and `staunton-relief.js` (the knight's carved relief): `node tools/site/ink_profiles.mjs` (site served) |
| `track_check.mjs` | Racing finale: exact progress captures, reverse playback, shard-draw verification and frame pacing; `--lifecycle` also checks rapid resize and click navigation. Supports `--size`, `--out`, `--preset` and `--reduced-motion`. |
| `ink_fluid_check.mjs`, `ink_phase_check.mjs` | The three-dimensional carrier on the GPU: projection across depth, conservative transport between slabs, finite drop packets (no pigment added while held), descending heads settling at their level, stage-independent extinction, removal transactions, two seeds that gather their own colour (each turns its water its own way, no swirl past its reach or drift past its bound, nothing at a clamp, the pre-balance mass held), and one fat plume in quiet water (ink conserved, falls a long way, slows, its cap widens, never collapses towards the concentration ceiling); `--out` saves the report. Frozen-carrier material-phase continuity. |
| `ink_occupancy_check.mjs`, `ink_piece_check.mjs` | Capacity-limited pigment transactions, stopped-supply conservation, aligned intake guides, partial volumes and the fully supplied sculpture endpoint. |
| `ink_plume_probe.mjs` | One plume at a time in an otherwise empty tank, on the real solver: its head's fall, speed and width, the stem, the peak concentration and the ambient water each half second, and a side-view sheet each second (`--drops`, `--secs`, `--out`, `--mobile`). |
| `ink_tank_probe.mjs` | The whole rain on the real solver at the Play-the-page pace on fixed steps (no scene, no frame clock, so runs compare exactly): clear water at each checkpoint (columns under .03 and under .10), the inked share by depth quarter, column percentiles and a side-view sheet. `--variants` runs several in fresh pages, each varying `plume` (PLUME fields), `frame` (the drive's water constants), `modes` (a scale on the broad modes) or `family` (one family alone: its footprint); `--at`, `--mobile`, `--out`. |
| `ink_body_probe.mjs` | The 32 seeds on the real solver and drive (carrier ink alone: no scene, no occupancy), each run with the seeds on and off on fixed 1/60 s steps: inert before .72, knots from the catchment's own ink (core ON ÷ OFF, origin labels), the turn traced through relabelled material coordinates (within ink-bodies.js turnBound), no swirl past the reach, clamps, hairs (ridge share ON ÷ OFF) and the follower at rest. Writes per-body JSON and dye sheets with each seed's reach at growth .25, .5 and .9; exits non-zero on a failed gate: `node tools/site/ink_body_probe.mjs [--variant play\|rest\|fast\|stall] [--mobile] [--out DIR]` (site served) |
| `ink_live_check.mjs` | First-entry framebuffer safety, slow-motion flow at fixed scroll (the water steps at the film clock's rest rate and still visibly moves), reverse/direct seeks and actual occupied-volume drawing; accepts `--size` and `--out`. |
| `ink_fallback_check.mjs` | Prepared rendering with unavailable float attachments, including first entry, late arrival and reverse seeks. |
| `ink_film.mjs` | Real-time forward, held and reverse recordings, with stage-state JSON; accepts `--size`, `--script`, `--name` and `--out`. |
| `seam_perf.mjs` | Timed seam playback and collection completion; accepts `--passes`, `--secs`, `--cpu`, `--size`, `--dpr` and `--strict`. |
| `tests/*.test.mjs` | unit tests: `node --test tools/site/tests/*.test.mjs` |
| `trace_route.py` | traces a Strava route screenshot into a vector polyline (`static/site/route-birkie.json`) |
| `serve.mjs` | static server close to GitHub Pages: `node tools/site/serve.mjs --port 8100` |
| `cdp.mjs`, `shoot.mjs` | headless Chrome library and screenshots of routes and sizes |
| `fixtures/` | Chess.com answers for the chess tests, and the original racing page the racing figures are checked against |

A destination's package is `<dir>/page/`:

- `meta.json`: the title, description, homepage line, hero copy, on-page index, module, stylesheets, old fragment ids and preview data
- `content.html`: the page body
- the page's own CSS and JS

The registry, `static/site/destinations.json`, gives the order, URLs and the style of each page.
`design/README.md` describes the six destinations and their styles, the sentence and the crystal, the seams, and how the homepage and the scene work.

Racing’s gravitational finale: `node tools/site/accretion_check.mjs /tmp/accretion-numerics.json` runs production-size timestep refinement and accounting checks. `node tools/site/accretion_movie.mjs --size 1440x900 --out /tmp/accretion-movies` records slow forward/reverse sequences and a contact sheet. See [the physical and artistic model](../../design/accretion.md).

`node tools/site/accretion_click_check.mjs` verifies the abbreviated Racing click can draw its shards before the full homepage orbit bake completes.
