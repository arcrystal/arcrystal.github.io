# Site tools

Python 3 and Node 22 or later. There are no packages to install. The browser tools drive the
Google Chrome already on the machine over the DevTools protocol.

| Tool | What it does |
| --- | --- |
| `build_pages.py` | writes every page from `static/site/*.json` and the destination packages: `python3 tools/site/build_pages.py [--only chess] [--check]` |
| `check_pages.py` | structural checks of the generated pages (one `h1`, metadata, every local link resolves, no retired media) |
| `contrast.mjs` | Checks text contrast in `static/site/styles.json` and on both sets of paper colors in `static/site/palette.css` |
| `headwaters.sh` | Rebuild Photography’s on-demand media with FFmpeg. Run `bash tools/site/headwaters.sh /path/to/HeadwatersII` with the master, score and rendered SLR in place. The seven timestamps choose the prints. |
| `appearance_check.mjs` | Test system appearance, keyboard switching, persistence, navigation and browser colors at desktop and phone sizes. |
| `chapter_check.mjs` | Test page turns, the observer, position fix and optics links, race days, summit and photo links on both layouts. Pass `--keyboard` to check Tab order through the live holds and verify that the full Sidereal camera is active. |
| `scotch_check.mjs` | Check the offline Scotch line, reply, replay and Back. Add `gpu` to rewind through the underwater board handoff. |
| `contours.mjs` | Generate the Presidential Range contour drawing from the flight’s local elevation data. Pass `--check` to verify it. |
| `headwaters_check.mjs` | Run `node tools/site/headwaters_check.mjs` for an end-to-end check of the camera, flight controls, reel, history, reduced motion and media failures. Starts its own local server. |
| `og_cards.mjs` | the share cards, `static/og/<page>.jpg`, each drawn by `og/card.html` in its page's style; run it after changing a page's name or line: `node tools/site/og_cards.mjs [id ...]` |
| `perf.mjs` | wheels down the homepage past the last band and reports frame times, style recalculation and layout, on the GPU, with the CPU throttled 4× and on SwiftShader: `node tools/site/perf.mjs [--strict]` |
| `preparation_check.mjs` | Compare the worker buffers on first load, reload and with storage disabled. Check that the stationary cover stops drawing and wakes up on scroll. |
| `opening_study.mjs` | Render **Critical Angle** with `node tools/site/opening_study.mjs --out /tmp/critical-angle`. Add `--roundtrip` to compare the exact WebGL pixels in reverse after releasing GPU resources. |
| `build_opening_wgsl.mjs` | After editing the opening GLSL, run `npm exec --package=naga-wasi-cli@0.1.0 -- node tools/site/build_opening_wgsl.mjs`, then rebuild the pages. The generated WebGPU shaders are only fetched on supported WebKit visits. |
| `loading_check.mjs` | Check navigation and playback while the renderer and Racing worker are delayed. Add `--webgpu` on a GPU machine to exercise the separate opening canvas in the test browser. Measure startup time separately in native WebKit. Test the Chess passage on direct entry, resize, delayed and broken atlases, and WebGL context loss with `--mode direct-ink`, `ink-resize`, `slow-ink`, `late-ink`, `failed-ink`, `ink-context` and `lost-ink-context`. |
| `opening_check.mjs` | Capture Critical Angle on the homepage and check the cover, reverse scrolling, the live About Me section and the handoff to Science. Run `node tools/site/opening_check.mjs --size 1440x900@2 --out /tmp/opening --perf --wheel --resize --film` or use `--size 390x844@2` for phone emulation. |
| `opening_fallback_check.mjs` | Verify the static cover, reduced motion, shader failure, scrolling during startup, mobile toolbar changes, playback controls, all six chapter jumps and direct links to About Me. |
| `scene_check.mjs` | the WebGL scene headless: screenshots of the hero, the six slide previews, each band, each seam with the meeting line at a quarter, half and three quarters of the screen, and each destination's hero: `node tools/site/scene_check.mjs --out DIR [--only NAME] [--preset nowebgl] [--reduced-motion] [--size 390x844]` |
| `staunton_sprite.mjs` | Builds both colors of all six replay and static diagram symbols from the same Staunton side profiles and crown dimensions as the 3D set. Run `node tools/site/staunton_sprite.mjs --check` to check the generated sprite. |
| `wash.cpp` | Regenerates the ink atlas at `static/site/scene/order/wash.webp` with C++17 and cwebp. The commands are in the source. |
| `reel_check.mjs` | Probe the glass, grid continuity, Boston rooflines, river shadows and Atacama star alignment on the GPU. Run `node tools/site/reel_check.mjs --base http://127.0.0.1:8100` against the local site. |
| `tests/science.test.mjs`, `tests/optics.test.mjs` | Check beam geometry, the landing pose, timing estimates, photon statistics, sorting and reconstruction from measured time bins. |
| `cosmos_check.mjs` | Checks Science’s cube flights, star landings, rotation, rapid seeks, reversal and handoff to the live pulsar. Run `node tools/site/cosmos_check.mjs --out /tmp/cosmos --size 1280x800@1` or use `390x844@2` for phone. The optional `--at .14,.35,.62,.86,1` takes eased progress from 0 to 1. Add `--film` to record real-time playback as `cosmos.mp4` with ffmpeg. |
| `cosmos_fallback_check.mjs` | Checks both cube passes and the Science click transition. Covers unavailable WebGL, reduced motion, a missing experiment, pause/resume, resize and graphics context recovery (`--only context`), loss of the optional spark shader (`--only steel`), and the original cube fallback when storm shaders fail (`--only legacy`). |
| `track_check.mjs` | Racing finale: exact progress captures, reverse playback, shard-draw verification and frame pacing; `--lifecycle` also checks rapid resize and click navigation. Supports `--size`, `--out`, `--preset` and `--reduced-motion`. |
| `peaks_check.mjs` | Checks the Outdoors flight, resize, the glass handoff and the fallbacks. Use `--size 390x844@2 --out /tmp/easel` for forward and reverse screenshots from the track through the painted autumn terrain. Add `--at=-.2,-.12,-.075,0,.115,.4` for custom positions or `--base URL` for an existing server. |
| `white_mountains.py` | Optional offline rebuild of the two local Outdoors textures from verified USGS 3DEP and NHD files. The script lists its separate Python dependencies and cache requirements. The normal build uses the checked-in files. |
| `tests/order*.test.mjs` | Tests the Photography to Chess passage, including piece and square formation, camera movement and the fit to the live board. |
| `order_check.mjs` | Exercises the homepage in Chrome at desktop and phone sizes. Checks the shadows under all twelve prints, direct seeks, reverse scrolling, resizing, accessibility and the title wash. Compares pixels across the live board handoff and hit-tests both links on short screens. Pass `--player-only --theme dark --out /tmp/timing` to time only the real player in dark mode. |
| `order_study.mjs` | Capture Photography → Chess locally in Chrome. Use `--view flight --film --player --size 1600x900@1.6 --native` for a device-resolution master or `--view close --yaw 35 --states 10,35,60,85 --received` for PNGs by mass. Defaults to b8 and `scene-shots/wisteria-passage`. Films need ffmpeg. See the stationary views below. |
| `order_optics.mjs` | Compare rendered colour and optical depth with selected pigment removed, measure carving coverage and check repeated frames on both layouts. |
| `seam_shots.mjs` | Screenshots at selected points on the transition clock. Use `--seam ink --seconds 0.5,0.89,1.36,1.53,1.77,2.51,2.8,3.61,5.14,5.99,6.85,8.35,9.68,10.62,12.62,13.18,13.7,15.41,16.55,17.37,18.41,18.65,18.88,19.44,20` for elapsed seconds on the served version, or `--at=0,0.25,0.5,1.2` for the shared clock. |
| `lighting_check.mjs` | Sample the header over all six homepage transitions on desktop and phone, switch themes in flight, and compare the restored image at a fixed scroll position. Use `--size` for one layout or `--base` for a running local site. |
| `seam_perf.mjs` | Timed seam playback. Use `--seam all --theme light --passes 4 --json /tmp/day.json` for all six at player speed. Also accepts `--secs`, `--cpu`, `--size`, `--dpr` and `--strict`. |
| `lens_check.mjs` | Measures brightness and black coverage with the clock frozen. Use `--dim` for the longest dim stretch, `--left` for luminance under the text, `--edge` for tears, `--probe` for the terrain texture on unit 7 and `--roundtrip` to visit Chess and return. For Photography, `--landing` keeps the real print images visible to compare the moving sheets with the clickable gallery before the ink arrives. Other seams use the canvas alone. |
| `lens_film.mjs` | Records a scripted seam (`--script "rest -0.2 2; scroll -0.2 1.22 30"`). The default keeps browser timestamps and reports frame gaps. For motion review, `--step` captures one screenshot per output frame at evenly spaced scroll positions and scene times. It defaults to 30 fps and accepts `--fps 60`. Both modes support `--size`, `--pointer`, `--hide-text` and `--reduced-motion`. On a seam without a hold, P carries the top edge of the band from the bottom of the screen to the top. |
| `lens-common.mjs` | What those two share: opening the homepage, seeking a held seam to P, the unit-7 probe and frame statistics. |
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
`design/README.md` describes the six destinations and their styles, the picture reel, the seams, and how the homepage and the scene work.

Racing’s gravitational finale: `node tools/site/accretion_check.mjs /tmp/accretion-numerics.json` runs production-size timestep refinement and accounting checks. `node tools/site/accretion_movie.mjs --size 1440x900 --out /tmp/accretion-movies` records slow forward/reverse sequences and a contact sheet. See [the physical and artistic model](../../design/accretion.md).

`node tools/site/accretion_click_check.mjs` checks that a header visit bypasses the glass effect and the next-page card from Science still plays it.

## Inspecting ink collection

A normal flight takes 20 seconds. The scene itself runs from 0 to 17.4
on a variable clock. Use `--clip` for elapsed player seconds,
`--at` for scene seconds, or `--states` for percentages of the selected
object's mass that have reached it. The last intake can precede the final
seal. The three arguments to `--range` are start and end in scene seconds,
then the output length in seconds. Hold the first two values equal and use
`--orbit` to examine one instant from every side.

For timings in code, `orderTime(seconds)` maps elapsed player seconds
to scene time. `orderElapsed(t)` reverses that mapping. The two helpers
live in `static/site/lerp.js`. Each piece and square also has a local
ink clock. Convert its release and arrival times with `sceneAt(receiver, local)`
in `pigment.js` before sending them to `--at`. The study's `--states` and
mass ledger already account for each destination’s intake schedule.

```sh
# The automatic player, with a virtual 60 Hz refresh for recording
node tools/site/order_study.mjs --view flight --film --player --size 1440x900@1.5
node tools/site/order_study.mjs --view flight --film --player --size 390x844@3 --theme dark --native

# Review the spill and the assembly on the live page
node tools/site/order_study.mjs --view flight --film --clip 0,3.4 --name spill
node tools/site/order_study.mjs --view flight --film --clip 13.7,20 --name assembly

# Hold a lens on the first intake, then isolate the white pawn's share
node tools/site/order_study.mjs --view fixed --center 2.71,1.14,15.94 --distance 10.36 --width 9.51 --yaw 10 --pitch 7 --size 1440x900@1 --film --clip 1.35,7.5 --name opening
node tools/site/order_study.mjs --view pull --square e2 --center 2.71,1.14,15.94 --distance 10.36 --width 9.51 --yaw 10 --pitch 7 --size 1440x900@1 --film --clip 1.35,7.5 --ledger --name pawn
node tools/site/order_study.mjs --view ride --square e2 --film --clip 2.51,7.21 --ledger

# Examine the b8 knight, its forked currents and an orbit at 85% intake
node tools/site/order_study.mjs --view close --received --states 10,35,60,85,95,100 --yaw=-9
node tools/site/order_study.mjs --view close --received --pulse 42 --film --clip 12.13,15.34 --yaw=-19 --pitch 5 --width 1.265 --name circuit
node tools/site/order_study.mjs --view close --received --pulse 21 --regions 372,478,58/1072,496,52 --range 9.79,12.35,3.1 --size 1248x1056@1 --yaw 15 --pitch 6.4 --center .023,.729,.01 --width .8 --distance 2.94 --name neck-and-muzzle
node tools/site/order_study.mjs --view close --received --film --range 10.89135,10.89135,6 --orbit 360 --name orbit

# Fix the approach to b8. Compare the whole scene, all loose and travelling ink, and b8's supply alone.
node tools/site/order_study.mjs --view fixed --freeze 9.86 --size 1440x900@1 --at 8.99,9.86,10.60549,11.57 --name chamber
node tools/site/order_study.mjs --view fixed --freeze 9.86 --size 1440x900@1 --at 8.99,9.86,10.60549,11.57 --core --upstream --dry --name water
node tools/site/order_study.mjs --view fixed --freeze 9.86 --size 1440x900@1 --at 8.99,9.86,10.60549,11.57 --core --upstream --dry --leg 8 --name local

# Hold the camera outside the queen's supply
node tools/site/order_study.mjs --view fixed --leg 6 --center=-3.44,.87,3.52 --width 11.18 --distance 11.07 --yaw 22 --pitch 9 --attenuation .23 --film --clip 7.91,12.48 --name queen
```

- The default capture uses the page's pixel budget. `--native` lifts that
  limit for a flight master. Use `--size` with an explicit DPR and
  `--out` and `--name` to keep alternate takes. Use `--square '#e5'` for
  the tile and `--square e2` for a piece.
- For a stationary view `--center`, `--distance` and field `--width` use
  world units. For `close`, give the centre in local carving coordinates
  and the distance and width in piece heights. Yaw and pitch use degrees.
- `pull` shows a single destination. Switch to `pools` to include the free
  residue of its sources, or `remaining` for only the residue. In the CSV
  the source columns partition the selected piece's free ink. Sum pending,
  jet, free, travelling, liquid and solid once each. In a filtered view
  the ledger still describes the whole piece.
- Use `--core` to withhold the carving, `--liquid` to withhold the bound
  layer too, and `--surface` to draw just the carving. Filter a source
  list with `--banks 55,56,57`. `--travelling` keeps only the span
  from release through arrival.
- In a fixed view `--leg 1` through `--leg 9` select the sources feeding
  e2, h8, g1, c7, f1, d8, b1, b8 and e1 in that order. The first pass also
  includes the e5 square. The filter acts on ink. Add `--core` to remove
  all solid geometry. Use `--upstream`
  to remove ink inside the pieces and `--dry` to omit the photographic
  columns and low wash. `--attenuation` sets the haze in a fixed study.
  Use its default value of 1 for direct comparisons with the flight.
- In a close view, replace `--film` with `--regions x,y,r/x,y,r` to log
  the mean optical depth in each disc at every frame of the range.
  Use output pixels measured from the top left. JSON retains the camera
  settings, sample times and readings before exposure. Repeat with and
  without `--pulse` to measure the arrival of a specific current.

For frame timing, close the recorder and run `node tools/site/order_check.mjs
--player-only --layout both --out /tmp/order-player`. Run without
`--player-only` to include page behaviour and fallback paths.
`ORDER_DENSE=1 node --test tools/site/tests/order*.test.mjs` adds a denser
clearance check. For image measurements use the GPU readback tool separately.

To check preparation from a cold start, run the local server and use
`node tools/site/loading_check.mjs --mode direct-ink`. The test checks for
one geometry job, its complete reply and worker shutdown. Use
`--mode progress-ink-worker` to check a job that reports progress
and finishes after the original 4.2 second timeout. Repeat with
`--mode blocked-ink-worker` and `--mode stalled-ink-worker` to check that
the same underwater scene can start after a refusal or a lost reply.
`--mode late-ink` holds the water atlas past the ordinary chapter timeout,
interrupts the wait with a wheel gesture and then plays from Photography.
It checks the last gallery position and the first frame after release.
`--mode stalled-ink` keeps the request open through a tab change and
30 seconds of visible waiting. It checks that the player can reach the
board and a late response cannot put the water layer back over it.
`tests/order-fields.test.mjs` transfers the buffers and checks every
sampled guide against the separate study, including shared branches.

```sh
node tools/site/order_optics.mjs --theme light --suite all --hz 12
node tools/site/order_optics.mjs --theme dark --suite all --hz 12
```

The suites are `entry`, `transport`, `pass`, `density`, `depletion`, `channel`,
`exposure` and `seek`. Use 12 Hz or more for all duration checks.

`channel` holds each approach camera fixed. It measures the loose and
travelling supply for the current pass and then for all depths. The
last local reading should be zero. A different plume can remain visible
through the same water. The mean and central readings give the fractions
of light absorbed by ink before shading. The central window spans half
the width and 60% of the height.

The `preview` samples follow the moving camera from 65% intake through
the last arrival. During each of the first eight passes, removing the
next supply must change at least one colour channel by 12/255 on more
than 1% of the image, on rays carrying at least 0.10 optical depth from
its upstream material. Adjacent pieces draw at overlapping times.
`transport` checks the overlap of their longest visible runs.

For `entry` and `transport`, a continuous
run counts consecutive samples where omitting that ink changes at least
one channel by 12/255 and its isolated optical depth reaches 0.10 over
at least 0.25% of the viewport. Depletion fixes the lens on the initial
source footprint. Compare `supply` for those banks and `water` for all
upstream ink with every carving removed. Both use the same initial footprint.
`reduction` keeps the carving in the depth test on the supplying banks.
`scene` includes the carving in the depth test and all the interior folds.
A forming piece can replace the departing cloud in projection. Read
the denominator and `support` alongside each ratio. Add `--footprints`
to write transparent annotations under `<out>/footprints`. Each PNG marks
the exact rays counted by `support` at the original WebGL resolution.
Use the same annotation on both stills of a fixed pair.

`exposure` reads the shaded water from full immersion through impact.
It counts pixels with alpha at least 254 in the 8-bit colour buffer.
`white` requires all three channels at 254 or above, `black` all three at
1 or below. Each must stay below 0.05% of the frame. For a denser check,
run `--suite exposure --hz 60` and use a separate `--out` directory.
`high` and `low` use 246 and 12. `top` and `bottom` count any
channel reaching 255 or 0. The luma array gives the 0.1, 1, 50, 99 and
99.9 percentiles on the same 8-bit scale. These are display values after
the lighting calculation. For the material itself, use `density`.

## Editing the Chess repertoire

Double-click **Edit Chess Repertoire.command** in this folder on a Mac. On any platform run
`node tools/site/repertoire.mjs --open` from the repository root. The terminal prints a
local URL. Keep it running while you edit and press Control+C when you finish.

1. Choose **New opening** or select an opening by name. The color sets the board orientation.
   Both players’ moves are part of each line.
2. Click two squares or drag a piece. To branch, click an earlier move and play a different
   continuation. The original line stays intact. The new line inherits notes up to the fork.
   Playing an existing continuation follows that line.
3. **Edit line** renames a variation, makes it the first line, trims later moves or removes it.
   **Import PGN or moves** accepts one line at a time from the normal starting position, including
   move comments. Paste plain moves such as `1. e4 e5 2. Nf3 Nc6` or a single PGN without variations.
   Enter an explanation in **Position note**. It applies to this position in the selected line.
4. **Save changes** (Command+S or Control+S) validates the whole book and writes
   [repertoire.json](../../chess/page/repertoire.json). **View saved book** opens the reader on
   the local Chess page. Only that JSON file needs to be committed and pushed to publish future
   repertoire edits. The reader loads it separately from the ratings and games.

The editor binds to 127.0.0.1. If another tab changes the file, use **Download JSON** to keep
a copy of the work in your tab before reloading. The public reader has no save endpoint.

The [WhiteMood](https://chessmood.com/course/whitemood-openings) and
[BlackMood](https://chessmood.com/course/blackmood-openings) studies combine the supplied
PGNs with playable continuations from the lesson text and diagrams. The raw files under
`chess/opening-repertoire/White/` and `chess/opening-repertoire/Black/` stay local.
Extend an exercise in place when the PDF gives its solution. Add a branch for a different
reply. Keep setups that skip turns in the notes. Never invent an opponent's move.

Each lesson note ends with a bracketed source that the reader displays below the note.
Keep it with the explanation when editing. A PGN question mark, a comment identifying a
trap or disadvantage, or a PDF showing the specific mistake can support a red arrow.
An engine score or an ordinary target square in a diagram is insufficient. The Scotch
PGN puts a question mark on the first of two consecutive Nxd4 moves. Pages 1 and 2
of the Scotch PDF identify White's recapture as the course move and Black's as the mistake.

To check the course lines against the local originals, run
`python3 tools/site/check_chessmood.py` with the `chess` Python package installed.
It lists personal recommendations separately and excludes them from the course totals.
It compares complete variation paths, checks PGN mistake symbols and checks that
marked moves have a source and agree across move orders. The reviewed continuations in
[chessmood-pdf-lines.json](chessmood-pdf-lines.json) are grouped by the source cited
in their final position note. The `|` separates the longest matching PGN prefix from
the moves added from the PDF. Check the cited pages before updating this list.

The public reader starts with Black. **Flip** switches to the other repertoire and remembers
each side's position. Pick an opening from its title menu, click a continuation, drag a piece
or select two squares. The reader matches positions across move orders, including castling
and en passant rights. Moves outside the book are temporary. **Return to book** restores
the last saved branch. If personal and course lines coexist, **ChessMood only** filters
the list and arrows to course lines.

Green arrows indicate recommendations and blue arrows show tracked replies. Personal moves
are purple by default. A personal line with `"recommended": true` uses green for your moves
and keeps the **My line** label. The PGN tag `RepertoireRecommendation` preserves this
choice until the move list changes. **ChessMood only** hides these lines.
The **Mark as a mistake** checkbox applies to all variations sharing the
move order in this opening. A marked opponent reply appears in red before it is played
and stays visible alongside the recommended response for one move. A mistake by the
repertoire player appears in amber. These are saved study notes, including practical
weaknesses, and work with the engine off. The editor recognizes PGN annotations
`?`, `??`, `?!` and their numeric forms `$2`, `$4`, `$6` on import.
The PGN tags `Source` and `MistakePlies` preserve the course link and marked half-move
numbers across export and import. Editing a title or note keeps the source link. Changing
the move list makes the edited line personal.

**Load Stockfish** starts the local [Stockfish 19 Lite single-thread build](../../static/vendor/stockfish/README.txt).
The score is from White's perspective. Analysis stops at depth 30, follows board changes,
and releases the worker on **Unload** or when leaving the page.

While the board is in view, use Left and Right to step one move back or forward,
Down to return to the starting position and Up to reach the end of the line.
With the board focused, use Shift + arrows to reach a square and Enter to select it.
Home and End also jump to the start and end, P plays or pauses, and F flips the board.
Run `node tools/site/repertoire_check.mjs` for a browser check of editing, saving and reading
a temporary repertoire with Chess.com offline.
