# A sentence for a front door, six destinations

The homepage is one sentence in Alex's voice. Its phrases are the menu, and the crystal beside it
is a gem with one facet per destination. Below come six bands, one per destination, each in its
own style and each with one piece that shows something true. One WebGL canvas draws every style's
world, the crystal, the seams where two bands meet and the click-to-expand effects, all from code:
there are no renders, no video and no 3D models. Photographs are real photographs. Without WebGL
(or on a software renderer), the CSS and SVG art stands in.

| # | Destination | Style | Palette | Type | World (scene) | The band's piece |
| --- | --- | --- | --- | --- | --- | --- |
| 01 | About Me | **House** | paper `#F4F2EE`, ink `#141416` | DM Sans | Paper | The role, three threads, three things built, and a strip of the AI Power Map's 224 moments you can read along |
| 02 | Science | **Liquid Cosmos** | Hubble's narrowband gold and teal (`static/site/scene/palette.js`, one source for the page, the sky and the transition): navy `#04080F`, `#EAF3F3`, teal `#3FDCD2`, gold `#F5B451`, cream `#F1DCAE` | Unbounded, JetBrains Mono | A nebula and stars; liquid-chrome drops with a gold-and-teal oxide sheen; instrument brackets tracking them | TRAPPIST-1 live, with its transit light curve |
| 03 | Racing | **Glacier** | ice `#E8F0F6`, `#0A1E2C`, glacier blue `#1767C2`, mint `#2BD9A8` | DM Sans | Caustic light through ice, contours, snow | The Birkie drawn at race pace while the clock runs to 2:28:49.04 |
| 04 | Outdoors | **Naturalist's Folio** | forest `#0F1913`, parchment `#EEE4CE`, brass `#CDA562` | Cormorant | The White Mountains as a Frank Lloyd Wright art-glass window at dusk, with a lantern | The 48 as an engraved skyline, lit in the order climbed |
| 05 | Photography | **Darkroom** | black `#0B0A09`, print white `#F2EEE6`, safelight `#E5483F` | DM Sans 300, JetBrains Mono | A red safelight, the tray's ripples, dust in the beam | A reel of twelve prints that develop as they reach the middle |
| 06 | Chess | **Ink & Mist** | paper `#F3EEE3`, ink `#1C1A17`, indigo `#2F4A6B` | Shippori Mincho | Ink-wash ridges and mist, with no cultural motifs | The Scotch playing on a brushed board, live ratings |

## The hero

> I'm Alex Crystal, a **generative AI engineer at MITRE**. I **race on skis and on foot**, have stood
> on **all 48 of New Hampshire's 4,000-footers**, **photograph the places I go**, **chase the strange
> corners of science**, and **play the Scotch**.

- **Pointing at a phrase** (hover, focus, or a facet of the crystal) floods the gem with that world from its facet, behind a prismatic front, and swaps the line beneath the sentence for a fact.
- **Clicking a phrase** expands into the page from the crystal.
- **On touch screens:**
  - the first tap shows the world, and the second opens the page;
  - until someone taps, the crystal tours the worlds every 5 s.

## Transitions: one process per destination

Every transition plays across the whole screen, the old page showing through until the new world
covers it, and each destination is told apart by its **process**, not its colours: in grayscale at
half speed no two look alike. The same process carries you in whether you scroll into the band or
click through to the page (`flight.js` and each process's plan hold the maths, `reach.js`, `opens.js` and each process's own file the drawing):

| Destination | Process |
| --- | --- |
| About Me, Résumé, Contact | **A maze carved by depth-first backtracking** from the click (a random spanning tree, carved on the CPU by `carveMaze` in `lerp.js`): corridors open down long winding passages and back out of dead ends, inked at their walls, and last the walls fill with paper; the ink fades in reverse order. |
| Science | **A vortex** (after the Burgers vortex, an exact solution of the Navier–Stokes equations) standing on the foot of the screen right beneath About Me and growing taller: a wide base, a trumpet closing into an orange core, a rim whirling at the top. The page is gathered into cubes up the screen behind its top, each height over a long window so some cubes lag (the foot is still giving up cubes as the upper middle starts). Each cube goes round the vortex one and a half to four and a half times, rising with the wind, in one of five swarms (a density wave turning with the wind), solid in front of the axis and pale glass behind it; then it is thrown down and out, swerving along a stretch of the Lorenz attractor, onto its new cell. A greedy schedule (lerp.js vortexPlan) builds the bottom corners first, then upward and inward, the middle top last; the wind's base leaves the foot once the gathering is done and climbs the screen, sharpening it. Where a cube has gone the paper shows an empty socket; the cubes bring Science in heavily blurred, and a narrow clearing front follows immediately beneath the vortex's lifting base. Each cell stays blurred a while after it is built and throughout the vortex itself, then sharpens just after the base passes. Science scrolls into the cleared foot while the vortex is still leaving, with its heading aligned to the top of the section. On a click the funnel runs from the link across the page, building it as it goes. |
| Racing | **Stardust, then frost**: one story, out and in and out and in. Seven of Science's giants end (four on a phone), spread so each remnant has room of its own and only the outer fringes of neighbours cross, red supergiants as well as blue (red ones are type II-P progenitors). Each breaks out in a flash that swells rather than pops (the ⁵⁶Ni → ⁵⁶Co light curve, a light echo, the gas flaring in [O III] then glowing in Hα) and leaves a spherical remnant, free then Sedov–Taylor: a shell seen through, limb-brightened by integrating along the line of sight, its gas in wisps of three-dimensional turbulence front and back, Rayleigh–Taylor fingers on its inner edge, teal ejecta knots within, a thin rim at the forward shock, a dark cavity where it swept the gas up. Gold and teal throughout (Science's palette). Then gravity's spots: the cooled gas breaks into clumps about a Jeans length apart (closer where dense), each cell of gas visibly falling in on itself (uniform free fall), the lanes between going dark, each snapping into a glowing lens drop of its gas's colour; Science's stars condense into beads (the plan repeats the sky's hash). A held moment: the windshield of jewels. Five nearby droplets fracture and collapse into a dark centre. The rest fall along worker-integrated gravitational trajectories into a deeply inclined accretion disc, with faster inner orbits and a shared Schwarzschild lens table. A measured collection event releases one wave that writes eight white-lined lanes; a second emerald wave unfolds the infield. The camera lifts and the same circular lane family grows straightaways, cooling into terracotta and settling into the measured artwork tile. Three quiet traveling glints remain. The longer hold preserves early supernova/dew scroll distances. Equations, explicit approximations and reproducible numerical/visual checks are in [accretion.md](accretion.md). A click plays the same story about the click in two and a half seconds: a star dies at the click and its light races out as a ring, lighting the remnants' gas over the old page; the gas falls into drops, the cold spreads from the click, and the click draws every shard in (a point sink: r = r₀√(1 − t/T)); Racing's night is left and the light gathers at the click, a new star, which once the page has changed goes out as the ring of dawn the new page opens behind. |
| Outdoors | **The mountains rise**: Racing's white ice settles into a primed canvas, seen from straight above, and thick paint lands on it a drop at a time: green, white-ish, yellow, orange and red splashes with fingers, satellite drops and spray, random at first, though each is the colour of the land where it falls. Soon the paint creeps out along its own kind of land (the forest's green up the slopes, the hardwoods' colours down the valleys, white along the high ridges), each blotch drawing back along the contours, until the canvas is the painted map of the White Mountains; the lakes are struck in last, in blue. The painting rises into relief and becomes the land as the camera dives past Franconia Ridge, along the Garfield Ridge to the Twins, over the Pemigewasset Wilderness to the Bonds, then turns to the Presidential Range: single crowns of spruce, fir, maple and birch, granite slabs, the first snow high up, level lakes mirroring the mountains, in a low October sun. It rises to look straight down: the map draws its contour lines in, low to high, marks the 48 and dashes in the Pemi Loop; then the land settles flat into its map, dusk falls, the contours straighten onto a square module and thicken into came, and the light comes through the glass band by band, the summits glowing red in the order they were climbed. A click leads the window from the click instead: molten lead runs out along its came, glowing at its tip, while the page dims into the dark glass; then the last light passes outward through it. |
| Photography | **Fire becoming memory**: the last low sunlight rakes Outdoors' art-glass window from its foot and its right, bringing up its amber, gold and ruby, and the window burns from within: ignition fronts start in the summits' red glass and race along the came, through the ridge and forest glass and slowly in across the lowland panes; each pane's colour heats to molten light, then darkens to char crossed by glowing cracks, the landscape still drawn in its came for a moment. It lets go as embers (charcoal with fire under its crust) and sparks. We close on one ember as the others lift round it; a swirling flow with no sources or sinks draws their paths out into long copper-and-gold ribbons, ever more slowly, and the one we followed goes out. The ribbons wind onto a vast turning torus, two families crossing as warp and weft, each strand slipping against its place until the coupling holds it, the gaps between them never repeating. The torus turns face on, we pass through it, and it unrolls into a rippling veil: folds of light, interference bands of ember orange, rose and violet, a little blue, on black. Three broad waves gather the veil into brilliant seams and leave darkness; the sparks they shed cool to fine silver grains, hanging. The grains settle, one ripple crosses the dark liquid, and Photography's own background develops out of them across the whole tile, already in place; the tile's words and reel come up over it. On a click the same fire spreads from the click, the page lets go as embers, and the new page develops out of the grain. |
| Chess | **Living ink** collects on the upper edge of the darkroom. Refilling pores release 128 viscous beads into a perspective pool covering the lower 60% of the frame, and keep falling as the surface rises over the camera; six late heads then come down from the top edge as tall plumes the shape of the four plume studies. Under water every plume head is a vortex ring seen side on, and through the main event its cap rolls up: its two cores wind the plume study's filaments into spiral curls and tendrils, black and ivory, while the caps breathe in Rayleigh's free-drop modes, black and ivory out of step; each black plume and its ivory neighbour swing round one another, passing in front and behind, their stems trailing and curling after them, their skirts curling the other way; now and then a head throws off a jet of ink that runs out, hooks at its tip and thins into mist; light shafts down between them from the surface. All 32 plumes acquire their own translucent piece silhouette; each solid, measured from that very study, fills from its landmarks as a liquid seeping through its ink (its volume the pigment deposited), sets from the inside out, and flies to its square. Every piece lands while the water still stands. Then the water leaves as it came: the rise played backward screen for screen, a pause on the opening pose while the darkroom's lights come on (the red lamps in its reflections turn white), and a fall that slides the far waterline off the bottom while crowns, bodies, the board and the page come out of the water, tallest first. |

**Clicks** (a menu item, a band, a phrase, a next-page card) cover in 1.3 s and reveal in 1.2 s.
Escape or a click skips to the end. **History steps** roll fog in and out in the destination's
colours (0.9 s each); **back to the homepage** still folds the page into its band.

**What it's made of.** Each band on the homepage has an information button in its corner (a native
popover) listing the algorithms behind its world, its live piece and the transition into it.
Science lists every algorithm on the site, by field (`#algorithms`). Both come from one file,
`science/page/algorithms.json`.

## Seams

With motion on, each seam has a stretch of page of its own, its **hold** (`home.js`, `HOLD` in
`lerp.js`): the seam scrolls in with the page, fills the screen and stays put for 1.75 screens of
scroll while its transit plays, then scrolls away as the next band arrives. The transit is drawn on
the whole screen as if already held; the strip's place on screen only reveals it. So it begins as
soon as the strip's top comes on screen (0.95 of a screen before the hold), from the foot of the
screen, right beneath the band above, and ends a fifth of a screen after (less for Outdoors, whose
heading follows straight after; Racing's, Photography's and Chess's bands wait in place under their
transitions and surface as they end, `HELD` in `lerp.js`). Each starts slowly (`holdEase`); Racing,
Outdoors, Photography and Chess pace theirs by a stretch table instead (`glassEase`, `folioEase`,
`darkroomEase`, `inkEase`), slowest at their endings.
Chess's hold uses an 8.67 multiplier, Photography's 4.4, Racing's 5.4, Outdoors' 3.2, Science's 1.6
(`HOLD.by` in `lerp.js`).

- **One process each.** Each seam runs its destination's process (above); the upper world comes
  apart into its own units, which fly, flow and settle into the lower world.
- **Pure function of scroll.** Progress `p` (0..1 through the hold) maps to `P = transitP(p)`, and
  each point flies while `P` passes its arrival (`flightAt`, `vortexU`, `layerA`, `filmU`).
  Everything is computed from that and
  the seed alone, so scrolling back un-builds the world exactly; stopping mid-seam leaves the units
  hanging, still gently moving.
- **Clean edges.** `P` runs past both ends, so the strip is at rest at both. Every process starts at
  the foot of the screen, so while the strip scrolls in, what lies at its top edge beside the band
  above is still at rest; and each has finished at the foot before the strip's foot shows above the
  band below.
- **Chameleon units.** A unit carries the upper world's colour where it leaves and the lower
  world's where it lands.
- **Fallbacks.** With motion off there are no holds: a still, plain seam straddles each boundary as
  before. Before the transit shaders are ready, the hold shows the plain seam.

| From → to | Process | Units | Transit |
| --- | --- | --- | --- |
| About Me → Science | a vortex | one cube a cell (~4,000 at 18 px; about a third in the air at once), ~1,400 flow lines | The vortex stands on the foot of the screen and grows taller; the page is gathered up the screen behind its top, some cubes lagging; the cubes swirl round it in five swarms and are thrown down and out, building Science from the bottom corners upward and inward, blurred; the vortex's base then lifts and climbs, sharpening it. |
| Science → Racing | spherical remnants, gravity’s spots gathering gas into drops, freezing and cleavage, dense eight-lane circulation, the track settling into Racing’s tile | worker-prepared drops and shards; six texels per shard (material, entry controls, lane, phase and clocks), instanced shards and short ribbons, analytic stadium geometry shared with the resting surface and generated SVG; reduced-resolution gas and incremental uploads retained | Supernovae and remnants, Jeans instability, free fall, freezing and cleavage; artistic cubic capture and arc-length circulation. Deterministic from scroll progress, including reversal. |
| Racing → Outdoors | paint into the White Mountains into art glass | none (a 2D painting, then a raymarched heightfield of the 48; the land, its water and the paint's plan built once in a worker) | Racing's ice becomes a canvas; drops of paint splash onto it and creep out along the land until it is the painted map; it rises into the White Mountains, flown in an October afternoon; from straight above, the map draws its contours, which are leaded into Outdoors' window as the light comes through it. |
| Outdoors → Photography | fire, embers, ribbons, a torus, a veil, silver | one ember a cell (~4,000, most of them sparks), ~700 ribbons of 20 segments, ~20,000 grains, each drawn instanced; the fire's plan (when it reaches each point of the window: Dijkstra over a 6 px grid of the leaded window, made once a screen size from Outdoors' plate) | The window burning along its own came; an ABC flow carrying the embers and drawing out their paths; Adler's phase locking onto quasi-periodic windings of a torus; a folded sheet's caustics and two-wave interference; three waves sweeping the veil into seams; grains settling; development by the H&D curve into Photography's live world. All a function of scroll progress, so it un-burns in reverse. Photography's band waits in place under it, as Racing's does, and surfaces as it ends. |
| Photography → Chess | Living ink | 128 entries feed 32 piece-forming plumes in a worker bake of 80 frames; the late heads' sheets carry their plume study outright. Packed material rings and four optical rails per ring follow the evolving camera. A bounded ripple pass deflects the darkroom reflection. The caps' roll-up and breath (`ink-swirl.js`) are inverse maps of the veils' study coordinates. The drain (`ink-tank.js` DRAIN, `ink-drain.js`) is the opening's own surface code with its level read from a scroll-mirrored table; one plane in the board's world, solved to meet the page on the tank's far line, uncovers what stands above it, read from the board picture's second attachment (each pixel's world height). | A finite-core vortex rolls the rim, localized currents pull its skirt into folds, and projected pigment thickness controls transmission. Each primary feeds its own shape, with a small share exchanged by adjacent like-colored plumes. A solid's liquid front leaves its three landmarks with radius set so its filled volume is its deposited pigment (`FILL`), dense ink ahead, viscous fingers at its edge; it sets behind a jammed, glinting band. Each cap's two cores turn the study about them by a Lamb–Oseen angle that only grows with the scroll. Landings ring the falling band in the rain's own packets, crowns ring the plane as they break it, and the far line reveals the band's words. |

Each band's world also sweeps a prismatic sheen across itself once, the first time it scrolls in.

## How it works

- **Homepage.**
  - `static/site/home.js` registers scene hosts:
    - the hero, with the crystal (mode 7);
    - one per band (its world, mode 0);
    - one per seam (mode 6), full screen and held while in its hold.
  - It also runs:
    - the sentence;
    - the bands' arrivals;
    - each band's piece (`powermap.js`, `race-pace.js`, `skyline.js`, `sims.js`, `previews.js`);
    - the header's ink.
  - Per frame it reads `scrollY` and nothing else from the layout; the layout is measured on resize.
- **Scene.** `static/site/scene/scene.js` owns a fixed canvas behind every page that survives router swaps. The shader is in `static/site/scene/glsl/`:

  | File | What it holds |
  | --- | --- |
  | `house.js` | The crystal and the paper |
  | `ink.js`, `glacier.js`, `cosmos.js`, `folio.js`, `darkroom.js` | The worlds |
  | `seams.js` | The plain seams (reduced motion, and while the transits compile) |
  | `flight.js` | The processes' maths, shared by every transition: the vortex, the panes' sweep and curl, each point's flight, the swirl, and the plan texture |
  | `reach.js` | Drawing shared by seams and clicks: the vortex's core |
  | `fire.js` | Outdoors → Photography and the click into Photography: the burning window, the one ember, the veil, the seams, development; its embers, ribbons and grains (`fire-plan.js` holds its clock, palette and maths) |
  | `living-ink.js`, `ink-impact.js`, `unmix.js`, `plume.js` | Depth-sliced pigment, landmark condensation, capillary release, overlapping waves and the click bloom |
  | `board3d.js` | Chess's board and pieces, sphere-traced (`board3d.js` and `staunton.js` beside the shader: the pieces' profiles, the camera, the Scotch as a function of time); the tile's and the transition's. The pieces are measured from the ink studies they form out of (`tools/site/ink_profiles.mjs` writes `staunton-ink.js` and the knight's carved relief, `staunton-relief.js`), their fields built in `board3d-worker.js`, each carrying its own study under its lacquer, drawn at the device's resolution up to a 4K screen's |
  | `transit.js` | The seams' ground (mode 8): live worlds at rest, snapshots where things move, each seam's process over both |
  | `units.js` | The instanced units (cubes and streamlines, drops and shards, embers, ribbons and grains) |
  | `opens.js` | The click transitions (cover, reveal, fog): the maze, the vortex (its cubes drawn over by `transit.js`), the dew and frost, molten lead along the came, the fire, the ink's bloom into the board |

  The canvas buffer drops its resolution when frames run long, and the pages fall back to their CSS art when even that is not enough.
- **Transits.** `static/site/scene/transit.js` takes over each seam whose pair it knows. Each frame:
  - It renders the two worlds over the strip into half-resolution snapshots, refreshing one of the
    two per frame, with the scene's own shader (offset by `uOrigin`).
  - Racing prepares droplet and shard trajectories in `dew-worker.js`. The scroll and click renderers use the packed textures managed by `dew-resources.js`. See [the accretion model](accretion.md).
  - What a seam or a click can work out ahead (Science's landing plan, Racing's drops, the fire's
    arrivals, a click's maze or lead) is made once and read from a texture by the ground and the
    units; Chess's pieces' distance fields and its card's picture are made once a size, ahead of time.
  - It draws the ground, then the units, with one or two instanced draw calls per seam.
  - Only seams on screen do any work, and only rows of units that can be in flight are drawn.
  - The grids coarsen on touch screens and when the resolution governor has stepped down.
  - The programs compile in parallel (`KHR_parallel_shader_compile`) or one per idle moment. Each
    draws a single pixel once it is ready, so the GPU builds its pipeline before the seam appears.
  - The pure maths (`holdAt`, `holdEase`, `transitP`, `flightAt`, `layerArrival`,
    `filmArrival`, `vortexSeamA`, `vortexTurn`, `vortexAt`, `carveMaze` in `lerp.js`) is tested in
    `tools/site/tests/lerp.test.mjs`; Chess's keyframes, pigment transfer, independent formation and board projection are tested in `living-ink.test.mjs`, its caps' roll-up and breath in `ink-swirl.test.mjs`, its drain and its click cure in `plume.test.mjs` (with `drain_look.mjs` comparing the falling water to the rising at equal levels), and its board (`staunton.js`: the pieces' profiles, the camera, the
    Scotch) in `board3d.test.mjs`.
  - **Performance.** Measured in headless Chrome on an M1 Max at DPR 2.
    - Scrolling the whole page both ways (about 30 s each way at 1440×900): 4,048 frames, none over
      20 ms, no long tasks, full resolution. At 2880×1800, 3 of 8,051 frames over 20 ms.
    - Each of the six click transitions at 1440×900 and 2560×1440: at most one frame over 20 ms (the
      page swap). During a click the buffer is capped at about 6 megapixels.
    - The living ink transition at 1440×900 ×2 and 390×844 ×3 in Chrome measured 16.7 ms at the 90th percentile in every stretch of P (`seam_perf.mjs --seam ink`). Prewarming the figure, filament, volume and crown-ripple passes during loading avoids first-entry shader compilation. Flow and occupied figures share a fixed 1.6-megapixel desktop / 1.05-megapixel phone grid. At rest Chess draws the existing board texture.
    - `tools/site/seam_shots.mjs` photographs a seam at chosen moments of its clock.
    - `tools/site/ink_bake_check.mjs` scrolls steadily from the top and checks Chess's fluid is in by its seam.
    - `tools/site/handoff_check.mjs` compares Photography → Chess's last held moments with the settled band's
      board (the board the transition cures must be the one the band draws: a mean difference of about 5 at
      P 1.16, where the band's words are still coming into focus).
    - With one process per destination: every seam held mid-transition runs at 60 fps at full
      resolution on a 2880×1800 window; scrolling the whole page at 1440×900, 4,048 of 4,048 frames
      at 16.7 ms; at 2880×1800, 22 of 8,031 over 20 ms and no long tasks.
- **Expand.** `static/site/expand.js` plugs into the router.
  - The scene draws the cover (the destination's process) in front of the page from the clicked element's rectangle.
  - The router swaps the page underneath.
  - Racing keeps its material above the new page until the radial clearing reaches the heading; a
    conservative circular DOM aperture exposes only fully cleared pixels. Other reveals play behind the hero.
  - Back to the homepage, the page's world fills the screen and folds back into its band.
- **Pages.**
  - Each destination is a package, `<dir>/page/`, holding `meta.json` and `content.html`.
  - `tools/site/build_pages.py` fills the markers in `content.html` from data:

    | Marker | Data |
    | --- | --- |
    | `<!--gen:races-->` | `athletics/page/races.json` |
    | `<!--gen:skyline-->` and `<!--gen:hikes-->` | `outdoors/page/peaks.json` |
    | `<!--gen:extremes-->` (Earth's Extremes, with an engraving per card drawn by `extreme_art`) | `outdoors/page/extremes.json` |
    | `<!--gen:powermap-->` | `ai-timeline/timeline-data.json` |
    | `<!--gen:timeline-->` | `about/page/timeline.html` |

  - The registry's `redirects` become small pages that forward old URLs (`/work/` and the old Coding page).
- **Science.** Each experiment is a module in `science/page/sims/`.
  - It exposes `mount(el, { reducedMotion, compact })`.
  - Its pure maths are exported and tested in `tools/site/tests/science.test.mjs`.
  - Every number comes from a source listed on the page.
- **Fallbacks.**
  - Motion is on by default, whatever the system's reduced-motion setting; the header's Motion
    button pauses it (`ac-motion` in localStorage). With Motion off:
    - the scene holds still;
    - experiments draw one frame;
    - prints are developed;
    - the 48 are lit.
  - Without JavaScript every page is complete and static.


### Ink under the darkroom surface

The homepage seam uses a shallow tank with one moving projection for the overhead filter lip, entries, the water plane and suspended pigment. The opening pinhole projection spreads the impacts across the upper three quarters of the visible surface. Each pore carries three finite charges and recoils between them. Its calibrated release volume obeys ΔρgV = 2πaγf for effective contact radius a and wetting factor f. The underside recedes as the camera turns under the water. Surface packets use ω² = (gk + γk³/ρ)tanh(kh), in the deep-water limit used by this tank. Their group velocities move their envelopes and their phases provide refractive slopes. [Drop formation](https://arxiv.org/abs/physics/0111003)

Sixty-four smaller charges each form a submerged thread and transfer their pigment into a neighboring parent plume as the threads mix. Each parent plume carries a stack of irregular material rings. Its leading rim rolls in a finite core with Ω(r) proportional to (1 − exp(−r²/2δ²))/r². Neighboring plumes share localized currents. A breathing pocket uses curl(wA) with A = (yz, −xz, 0) and a smooth Gaussian envelope w. Inertial lag separates its head from its fringe. Landing guides and elastic recoils are artistic controls. The per-color mass ledger runs independently of exposure. [Falling ink and vortex breakup](https://makingscience.royalsociety.org/items/pp_7_22/paper-on-the-formation-of-vortex-rings-by-drops-falling-into-liquids-and-some-allied-phenomena-by-joseph-john-thomson-and-hugh-frank-newall) · [Controlling incompressible motion](https://www.cs.ubc.ca/~rbridson/docs/bridson-siggraph2007-curlnoise.pdf)

The optical studies `ink-density.webp`, `ink-knight-density.webp` and `ink-figure-density.webp` store transmission. Four curved internal sections carry this detail with each plume. The non-knight atlas holds the two royal finials, a split mitre, a crenellated tower and two pawn variants. The worker shapes the rails and the external sheet before lacquer forms. Each piece has its own assembly time, orientation and position. The wet filter and airborne drops are composited above the reflective surface. The moving normals sample the same generated darkroom wall in `darkroom-reflection.webp` for paint and water. Fresnel reflection, pigment transmission and a short bright meniscus make the waterline readable as it passes the camera. An airborne drop ends at contact. A torn descending core, two curling skirts and dispersed mist replace it immediately, with no submerged bead.

The underwater scene uses one three-dimensional carrier from its first plume, rather than fading a baked mist picture into a separately shaded liquid. Desktop stores eight pigment layers (448 on the long side; a squarer screen keeps no more cells than a 16:10 one); mobile stores four (256). The water velocity is a staggered XYZ grid across those same layers, 96 desktop / 64 mobile on the long side, each layer 2.25 (desktop) or 3 (mobile) velocity cells deep, and one warm-started pressure projection (16 / 12 sweeps) makes it divergence-free as a volume, so the slabs exchange water instead of sharing one planar flow. Pigment is moved by MacCormack transport within a layer and by upwind face fluxes between layers, in conservative form. Material coordinates, age, the stage and each parcel's neutral level ride the velocity grid, mass-weighted so empty water never dilutes them (the level by the square of the ink, so a dense head keeps its own family's level instead of averaging it away with the haze it meets). The carrier is stored as the underwater camera sees it (ink-tank.js `CARRIER_CAMERA`); before the camera dives, and while the water drains, the display re-projects each slab through the moving camera, so ink that sank out of the opening view is still there when the camera arrives.

Every drop of the rain releases one finite packet as it lands: a lumpy vortex-ring head (seen from the side, the two dense lobes of a cauliflower head), a torn translucent skirt and a narrow stem back to the surface, with a short downward impulse. Nothing else adds pigment, and a drop that has landed never lands again, however the scroll moves; holding the scroll moves the ink without adding to it. Pigment is heavier than the bath and drags as it entrains water, and the bath is stratified: each family's ink is neutral at the height where its piece will form, so a head descends, slows and spreads there as a sheet. One transported stage coordinate (0 a plume, 1 a rolled smoke sheet, 2 a cohesive liquid) relaxes locally towards a target that rises with progress and concentration (Ds/Dt = (s_target − s)/1 s), so dense cores turn liquid before dilute fringes. The stage lightens the heads and changes confinement and viscosity; it changes light but never extinction. As ink condenses (weakly in rolled smoke, fully as liquid, and not at all in faint haze, which stays a smoky fringe) it gathers itself: the pigment drifts up the gradient of its own concentration smoothed over about 2.6 velocity cells, u = k∇ln(ε + G∗ρ), but only across the local flow, so folds narrow into ribbons that run along the streamlines instead of clumping into spots. The blur leaves the grid scale neutral, so no dots or blocks form; the drift fades as ink nears a liquid's full concentration, so a ribbon stops narrowing before it could become a hair; transport carries the matching continuity term, so ink is conserved. It runs through the liquid beat and hands over to the pieces' own collection by P .87. Liquid is lit as a wet body: a deeper, less scattered core, a satin crown, a glint along its meniscus and a crisp rim, while smoky fringes keep their silver linings. Derivatives for light use a ring of eight samples, so no edge is outlined along the grid axes, and the shaded slabs are reconstructed with a cubic B-spline, so a crisp edge never shows the cache's cells. One shared optical material uses T = exp(−∫σ_tρ ds). No texture is stamped on a head: its lobes and tears are the water's own resolved structure. Light sees each layer with a little of its neighbours, so a fat head's edge is not drawn once per slab (stacked contours), while the carrier keeps its own layers and mass. Each cell's light is shadowed by the ink between it and the lamp, out to about a fifth of a screen height, so a fat cloud shades its own underside, dense heads absorb and thin folds transmit. Ivory is a scattering cloud: light reaches deep into it, so a dense ivory head reads pearl-white on its lit side and soft grey only in its own shade, never murky. This is an artistic model of pigment suspension and condensation, not a thermodynamic one. [Smoke simulation](https://graphics.stanford.edu/~henrik/papers/smoke/smoke.pdf), [GPU fluids](https://developer.nvidia.com/gpugems/gpugems3/part-v-physics-simulation/chapter-30-real-time-simulation-and-rendering-3d-fluids), [Volume transmittance](https://www.pbr-book.org/4ed/Volume_Scattering/Transmittance)

The transition plays as a film (`ink-clock.js`). The scroll moves its story on (Q, which drives the camera, the drops in the air, the flights and the drain); when the page stops, the film goes on in slow motion rather than running on at full speed or freezing. The water runs on the film's own seconds (tau) at a rate set by the scroll's speed against Play the page (1×, the pace the water has always been seen at) and eased down to 0.15× at rest, where the story may creep up to 0.05 ahead of the scroll (none from P 1.03, so the band's surfacing stays on the scroll) and the pieces' formation (F) keeps creeping on. A reverse moves the story back at once and sheds the lead; a seek is never read as a fast scroll. The header and the caption follow the story the canvas shows. `ink-fluid.js` takes fixed 1/60 s material steps on that clock (two in one frame only on a sustained 30 Hz display); the draw blends the last two steps' light, each carried along the water to the moment shown, so slow motion has no judder. Each drop is a fat plume (`ink-fluid.js` `PLUME`): a compact, gently lobed ball released just under the surface, sized for its piece (and narrower on a narrow frame), with the faint column it left from the surface. Its own jet drives the core down and travels with the head, so the rim lags and rolls into a mushroom cap and the stem builds behind it, never pulled at the surface (hairs). The head stays heavy while young and falls a long way, slowing as the water it takes in dilutes it and widening its cap; the bath is stratified softly and deeply, with drag on the fall growing near the level, so it glides in without bouncing and spreads there; settled ink holds its place (its pull towards the level fades with age, and full drag returns), so overlapping families cannot turn the tank over. The tank is otherwise quiet: no stirring jets or dipoles, only broad, slow divergence-free modes. A GPU energy reduction over everything but young plumes may only calm those modes and damp excess motion, never drive them harder (boosted, they spun the tank into gyres); a speed limit bounds late frames. Plumes roll into smoke with their own age; the liquid stage still follows the story. Color-selective collection drift represents artistic flow into the receiving solids. A seek (or a reverse that would bring landed drops back into the air) rebuilds every landed drop as its packet would be by then (spread, with its concentration falling as the cube of its radius so it carries the same ink, lowered towards its level, at that stage) and runs the water for a few steps before the frame is shown. No accumulated framebuffer trail history is used.

Each family's formStart activates an invisible receiving cavity with the exact final sculpture's camera and signed distance field. A cached GPU jump flood bends black and ivory toward their separate contours. An additional guide identifies the receiving piece and its object-space entry point. Initial inlets follow the internal landmark branches and widen with actual collected volume. Every receiving point lies on its incident camera ray, preserving its projected coordinates. The guide supplies a constraint, not visible chess material.

`ink-occupancy.js` stores actual occupied mass and mass-weighted wet age in object space: 24³ cells per ordinary piece, 40³ for the featured knight on desktop, with smaller mobile fields. The analytical sculpture clips the rendering independently of voxel resolution. Initially occupied branches are the molecular scaffold itself. Symmetric fluxes spread accepted liquid through the cavity while limiting both donor and receiving capacity. Local diagonal links preserve narrow features; longer links require every intervening cavity cell to contain pigment and represent unresolved capillary channels. Their attraction weakens as saturation rises, allowing the last cavities to fill. There is no separate complete shell behind these branches. A compact optical reconstruction kernel smooths the cell grid without changing stored mass. Dilute material uses volumetric scattering; surface normals develop only at a resolved cohesive interface, avoiding reflective beads at numerical density extrema. Sparse occupied material renders translucently; joining volumes gain optical thickness and wet reflections, then set from local saturation and material age. Empty cells remain empty at late scroll progress. Flight waits for the measured filled and aged state.

Capture is a transaction: freeze the source and entry guide, splat proposed mass into receiving cells, cap acceptance by their remaining capacity, commit the representable voxel change, then remove only its corresponding fraction from the free carrier. Rejected pigment stays in water. The flow guide follows the same internal receiving branches as the transfer, and follows available depth along each incident ray as those branches fill. Late uptake also samples the rear cavity along that same ray so its projected filament stays registered. The optical-to-model conversion accounts for viewport aspect and transfer-cell area. Completed receivers withdraw their gathering and entry fields together; residue cleanup waits for all receivers. The per-color ledger is M_free + M_received = M_injected − M_escaped − M_cleared. Received ink includes both wet and cured material. The transfer uses bounded point draws, no atomics and no per-voxel CPU updates. Float accumulation follows the available precision; diagnostics measure storage and summation error rather than claiming exact arithmetic. [WebGL floating-point blending](https://registry.khronos.org/webgl/extensions/EXT_float_blend/)

The piece renderer integrates occupied material inside the exact cavity. Its wet-density interface supplies the early normals. Normals and reflections converge to the original sculpture locally as the available ink saturates it. The final surface shader is the board's unchanged material. Validation must distinguish filling from opacity: no supplied pigment produces no body; stopping supply stops growth; a one-sided inlet leaves unsupplied regions empty; and only a fully filled piece must match the full resting silhouette.

Opening, independent formation order and water camera retain their scroll landmarks. Visible-time turbulence continues at fixed scroll; backward scrolling steers this live field rather than literally reversing numerical time. A discontinuous seek reconstructs the layered carrier and partial occupied volumes together from the prepared reference. It never seeds an opaque complete silhouette into otherwise empty material. Resize cancels stale preparation. Paused motion and unavailable float rendering retain stable fallback selection. Shader variants and render-target combinations are warmed under the existing loading page.

Simulation working storage is bounded separately from the existing scene framebuffers and prepared optical atlas: at most 32 MiB desktop / 16 MiB mobile. The carrier itself is 13.3 MiB at 1440×900 and at most 21.3 MiB for a square desktop screen (5.4 MiB phone); the planar solver and the whole-plume source bands are gone. Transient transfer and wetting allocations are reused. Collection geometry and voxel statistics stay on the GPU; a parallel reduction keeps exact fill and age on the GPU. Reused occlusion queries report up to four completion flags per frame to JavaScript, avoiding pixel-buffer copies and query-allocation churn. Shared rank capacity tables and the existing demand allocation also supply a packed render cache, halving volume-sampling traffic without another simulation allocation.

Chess's hold is 8.67, twenty percent longer than 7.225. Its 3.75 base, 2.35 plume/condensation interval, 1.795 individual filling interval and .775 drain interval preserve the opening and the existing perspective water fall. The final fall continues below the board, with release at P 1.2. `tools/site/ink_film.mjs` records forward motion, held circulation and reverse steering. The numerical and sculpture fixtures run alongside the deterministic drive tests; recorded evidence is kept under `scene-shots`.

The optical renderer shades the eight/four material layers once at their actual carrier resolution into an RGBA16F cache. Both the free flow and initial wet sculpture sample this same light. Native composition clips those optical slabs around the real occupied volume; it does not rerun expensive scattering at every display pixel. This render cache is bounded at 12 MiB desktop / 2 MiB phone and is accounted separately from simulation state, like the scene color/depth targets. Flow and figure material share a fixed 1.6-megapixel desktop / 1.05-megapixel phone grid. The homepage ink composite chooses a 2-megapixel ceiling before its first droplet, avoiding quality changes at material boundaries. Detailed final profiles are still evaluated analytically.
