# Site tools

Python 3 and Node 22 or later. There are no packages to install. The browser tools drive the
Google Chrome already on the machine over the DevTools protocol.

| Tool | What it does |
| --- | --- |
| `build_pages.py` | writes every page from `static/site/*.json` and the destination packages: `python3 tools/site/build_pages.py [--only chess] [--check]` |
| `check_pages.py` | structural checks of the generated pages (one `h1`, metadata, every local link resolves, no retired media) |
| `contrast.mjs` | WCAG contrast of every text pair in `static/site/styles.json` |
| `headwaters.sh` | Rebuild Photography’s on-demand media with FFmpeg. Run `bash tools/site/headwaters.sh /path/to/HeadwatersII` with the master, score and rendered SLR in place. The seven timestamps choose the prints. |
| `headwaters_check.mjs` | Run `node tools/site/headwaters_check.mjs` for an end-to-end check of the camera, flight controls, reel, history, reduced motion and media failures. Starts its own local server. |
| `resume_pdf.mjs` | prints the résumé page to `resume/Alex-Crystal-Resume.pdf` (US Letter, the page's print styles); run it after editing `resume/content.html`: `node tools/site/resume_pdf.mjs` |
| `og_cards.mjs` | the share cards, `static/og/<page>.jpg`, each drawn by `og/card.html` in its page's style; run it after changing a page's name or line: `node tools/site/og_cards.mjs [id ...]` |
| `perf.mjs` | wheels down the homepage past the last band and reports frame times, style recalculation and layout, on the GPU, with the CPU throttled 4× and on SwiftShader: `node tools/site/perf.mjs [--strict]` |
| `preparation_check.mjs` | Compare the worker buffers on first load, reload and with storage disabled. Check that the stationary cover stops drawing and wakes up on scroll. |
| `opening_study.mjs` | Render **In color** with `node tools/site/opening_study.mjs --range 0,1,41 --out /tmp/reel`. Add `--roundtrip` to compare the exact WebGL pixels in reverse after releasing the textures. |
| `loading_check.mjs` | Check navigation and playback while the renderer and Racing worker are delayed. |
| `opening_check.mjs` | Capture the flight into About Me and check the handwritten greeting, reverse scrolling and handoff to Science. Run `node tools/site/opening_check.mjs --size 1440x900@2 --out /tmp/opening --perf --film` or use `--size 390x844@2` for phone emulation. |
| `opening_fallback_check.mjs` | Verify the static cover, reduced motion, shader failure, playback controls, all six chapter jumps and direct links to About Me. |
| `scene_check.mjs` | the WebGL scene headless: screenshots of the hero, the six slide previews, each band, each seam with the meeting line at a quarter, half and three quarters of the screen, and each destination's hero: `node tools/site/scene_check.mjs --out DIR [--only NAME] [--preset nowebgl] [--reduced-motion] [--size 390x844]` |
| `staunton_sprite.mjs` | Builds both colors of all six replay and static diagram symbols from the same Staunton side profiles and crown dimensions as the 3D set. Run `node tools/site/staunton_sprite.mjs --check` to check the generated sprite. |
| `ink_profiles.mjs` | Measures how each ink study maps to the solid piece. The tournament set uses the geometry in `static/site/scene/staunton.js`. |
| `cosmos_check.mjs` | Checks Science’s cube flights, star landings, rotation, rapid seeks, reversal and handoff to live TRAPPIST-1. Run `node tools/site/cosmos_check.mjs --out /tmp/cosmos --size 1280x800@1` or use `390x844@2` for phone. The optional `--at .14,.35,.62,.86,1` takes eased progress from 0 to 1. Add `--film` to record real-time playback as `cosmos.mp4` with ffmpeg. |
| `cosmos_fallback_check.mjs` | Checks both cube passes and the Science click transition. Covers unavailable WebGL, reduced motion, a missing experiment, pause/resume, resize and graphics context recovery (`--only context`), loss of the optional spark shader (`--only steel`), and the original cube fallback when storm shaders fail (`--only legacy`). |
| `track_check.mjs` | Racing finale: exact progress captures, reverse playback, shard-draw verification and frame pacing; `--lifecycle` also checks rapid resize and click navigation. Supports `--size`, `--out`, `--preset` and `--reduced-motion`. |
| `peaks_check.mjs` | Checks the Outdoors flight, resize, the glass handoff and the fallbacks. Use `--size 390x844@2 --out /tmp/easel` for forward and reverse screenshots from the track through the painted autumn terrain. Add `--at=-.2,-.12,-.075,0,.115,.4` for custom positions or `--base URL` for an existing server. |
| `white_mountains.py` | Optional offline rebuild of the two local Outdoors textures from verified USGS 3DEP and NHD files. The script lists its separate Python dependencies and cache requirements. The normal build uses the checked-in files. |
| `tests/ink-material*.test.mjs`, `tests/ink-membrane.test.mjs`, `tests/ink-anatomy.test.mjs` | The active ink implementation: finite parcel history, mass, source lineage, connected concentration profiles, geometry, packed interpolation, bounded breathing and shared sculpture anatomy. |
| `ink_fluid_check.mjs`, `ink_phase_check.mjs`, `ink_occupancy_check.mjs`, `ink_piece_check.mjs` | Isolated checks for the former live solver; these are not acceptance tests for the active homepage material renderer. |
| `ink_live_check.mjs` | First-entry framebuffer safety, bounded breathing at fixed scroll, reverse/direct seeks and material collection; accepts `--size` and `--out`. |
| `ink_fallback_check.mjs` | Finished static Chess and removal of its long hold when float rendering is unavailable. |
| `seabed_look.mjs`, `handoff_check.mjs` | Sample the light and color as the camera descends to the sand, then compare the assembled board with the live game. Both accept `--size` and `--out`. |
| `ink_film.mjs` | Records forward scroll, pauses and reverse scroll with the browser's frame timestamps. Use `--follow b8,b8` to save the projected centers of the b8 knight and its square alongside the film for synchronized close-ups. |
| `ink_formation_check.mjs` | Captures actual material collection and crops every piece near 20%, 50% and 80% mass into rank contact sheets, using the renderer's finalized sites. |
| `ink-material-check.mjs` | Actual elapsed GPU queries, reported separately from animation-frame cadence; accepts `--size`, `--secs`, `--base` and `--out`. |
| `ink_material_check.mjs` | Isolated production material renderer: shader and framebuffer checks, finite reconstruction and repeatable reverse-seek pixels. |
| `ink_sculpture_study.mjs` | Use `--study frozen` to hold the ink, pieces and squares at phase .835 and fly the camera through them. Use `--study fixed` to hold the camera at .56 while the jets descend and form sculptures. Both export numbered JPEG frames against neutral water and accept `--phase`, `--frames`, `--size`, `--base` and `--out`. |
| `ink_material_head_coverage.mjs`, `ink_material_idle_coverage.mjs`, `ink_material_core_optics.mjs` | Report coverage and optical depth for the sixteen shared plume volumes. Run with an optional report path followed by an optional fixture from `ink_material_fixture.mjs`. Default reports are in `scene-shots/ink-sixteen/`. |
| `ink_material_support.mjs` | Checks that the final parcel density supports the complete shared piece anatomy, including fine features. |
| `ink_material_idle_coverage.mjs` | Checks actual rotating-kernel containment through a complete bounded breathing cycle, including between-key times and per-drop activation. |
| `ink_material_transfer_audit.mjs` | Measures the surface-to-body packet transfer against the tessellated fold, including centroid, spread, finite receiver acceptance and endpoint support. |
| `ink_material_growth_audit.mjs` | Reports actual collected-mass growth windows at several quantiles; distinguishes authored timing from the central, most visible growth interval. |
| `seam_perf.mjs` | Timed seam playback and collection completion; accepts `--passes`, `--secs`, `--cpu`, `--size`, `--dpr` and `--strict`. |
| `lens_check.mjs` | Measures brightness and black coverage with the clock frozen. Use `--dim` for the longest dim stretch, `--left` for luminance under the text, `--edge` for tears, `--probe` for the terrain texture on unit 7 and `--roundtrip` to visit Chess and return. For Photography, `--landing` keeps the real print images visible to compare the moving sheets with the clickable gallery before the ink arrives. Other seams use the canvas alone. |
| `lens_film.mjs` | Records a scripted seam (`--script "rest -0.2 2; scroll -0.2 1.22 30"`). The default keeps browser timestamps and reports frame gaps. For motion review, `--step` captures one screenshot per output frame at evenly spaced scroll positions and scene times. It defaults to 30 fps and accepts `--fps 60`. Both modes support `--size`, `--pointer`, `--hide-text` and `--reduced-motion`. On a seam without a hold, P carries the top edge of the band from the bottom of the screen to the top. |
| `lens-common.mjs` | What those two share: opening the homepage, seeking a held seam to P, the unit-7 probe and frame statistics. |
| `tests/*.test.mjs` | unit tests: `node --test tools/site/tests/*.test.mjs` |
| `trace_route.py` | traces a Strava route screenshot into a vector polyline (`static/site/route-birkie.json`) |
| `serve.mjs` | static server close to GitHub Pages: `node tools/site/serve.mjs --port 8100` |
| `cdp.mjs`, `shoot.mjs` | headless Chrome library and screenshots of routes and sizes |
| `fixtures/` | Chess.com answers for the chess tests, and the original racing page the racing figures are checked against |

Run `node tools/site/ink_material_transfer_audit.mjs` or `node tools/site/ink_material_growth_audit.mjs` from the repository root. Each prepares the desktop and phone plans from the current checkout and writes its report under `scene-shots/ink-material/membrane-v2/`. To reuse the same prepared plans across both audits, run `node tools/site/ink_material_fixture.mjs scene-shots/ink-material/plans.bin`, then pass that file as the first argument to either audit. An optional second argument selects a report path. Regenerate the saved plans after editing the scene.

A destination's package is `<dir>/page/`:

- `meta.json`: the title, description, homepage line, hero copy, on-page index, module, stylesheets, old fragment ids and preview data
- `content.html`: the page body
- the page's own CSS and JS

The registry, `static/site/destinations.json`, gives the order, URLs and the style of each page.
`design/README.md` describes the six destinations and their styles, the picture reel, the seams, and how the homepage and the scene work.

Racing’s gravitational finale: `node tools/site/accretion_check.mjs /tmp/accretion-numerics.json` runs production-size timestep refinement and accounting checks. `node tools/site/accretion_movie.mjs --size 1440x900 --out /tmp/accretion-movies` records slow forward/reverse sequences and a contact sheet. See [the physical and artistic model](../../design/accretion.md).

`node tools/site/accretion_click_check.mjs` verifies the abbreviated Racing click can draw its shards before the full homepage orbit bake completes.
