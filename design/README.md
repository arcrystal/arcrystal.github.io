# Six views

Alex’s picture reel opens onto six sections. Each has its own visual style. The fixed WebGL
canvas draws the transitions and the scenes behind the pages. The cover uses Alex’s photographs
in both the moving and still versions.

| # | Destination | Style | Palette | Type | World (scene) | The band's piece |
| --- | --- | --- | --- | --- | --- | --- |
| 01 | About Me | **House** | paper `#F4F2EE`, ink `#141416` | DM Sans | Paper | An introduction and a printed wave of 224 threads |
| 02 | Science | **Liquid Cosmos** | Hubble's narrowband gold and teal (`static/site/scene/palette.js`, one source for the page, the sky and the transition): navy `#04080F`, `#EAF3F3`, teal `#3FDCD2`, gold `#F5B451`, cream `#F1DCAE` | Unbounded, JetBrains Mono | A nebula and stars; liquid-chrome drops with a gold-and-teal oxide sheen; instrument brackets tracking them | TRAPPIST-1 live, with its transit light curve |
| 03 | Racing | **Glacier** | ice `#E8F0F6`, `#0A1E2C`, glacier blue `#1767C2`, mint `#2BD9A8` | DM Sans | Caustic light through ice, contours, snow | The Birkie drawn at race pace while the clock runs to 2:28:49.04 |
| 04 | Outdoors | **Naturalist's Folio** | forest `#0F1913`, parchment `#EEE4CE`, brass `#CDA562` | Cormorant | The White Mountains as a Frank Lloyd Wright art-glass window at dusk, with a lantern | The 48 as an engraved skyline, lit in the order climbed |
| 05 | Photography | **Darkroom** | black `#0B0A09`, print white `#F2EEE6`, safelight `#E5483F` | DM Sans 300, JetBrains Mono | A red safelight, the tray's ripples and glints, dust in the beam (the nearest out of focus) | Twelve prints on two sweeping rows, three in portrait. Select a print to open its photograph |
| 06 | Chess | **Ink & Mist** | paper `#F3EEE3`, ink `#1C1A17`, indigo `#2F4A6B` | Shippori Mincho | Ink-wash ridges and mist, with no cultural motifs | The Scotch playing on a brushed board, live ratings |

## The picture reel

Each of the six frames links to a section. Hover or focus a frame for a preview. On a
touch screen the first tap previews the section and a second tap opens it.

The still reel and page links are available from the start. `loading.js` tracks
background preparation as long as the page is mounted. The reel can play as soon as
the opening is available. The remaining scenes prepare independently.
`player.js` uses the actual scroll positions measured in `home.js` for the six chapters.
Pause, resume or replay a chapter in the dock. Choosing a chapter jumps to the start
of its transition. Close the dock to keep reading from the same spot.

Scroll or choose **Play the page** for **In color**. Six stripes peel off the reel
as silk ribbons. The camera passes between the folds as they curl into a glass pen.
Its nib writes “hello” and the last stroke reveals a sheet of ivory paper. A pullback
shows the note tucked into an airmail envelope. The letter slips free and fills the
screen. The greeting stays on the page above the live About Me link. Clicking the
reel’s About Me window still takes the shorter maze route.

The ribbon meshes begin on the three cubic curves printed on the label. During the
close pass a depth texture controls focus and shadows. Each ribbon then winds
around one sixth of the glass shaft, turning its weave into a raised flute. The
shaft, split nib and contact shadow follow the same moving point. The mark on the
nib also appears in the wax seal.

`scene/signature-plan.js` samples the Bézier strokes at equal distances. Their
turning angles set the pen speed. Three lifts connect the four strokes without
drawing across the gaps. The underline runs back from the o. The shader and SVG
use matching cubic Hermite curves, with pressure measured along each stroke.
The letter expands towards the measured greeting on the live page and the heading
and biography appear together. The SVG takes over at the same size, weight and
position. These poses depend only on scroll position and layout.

`tools/site/build_pages.py` places the six photographs over the artwork in
`static/site/scene/data/reel.svg`. The renderer in `scene/opening.js` reads this same list of
images into a texture array and `cover.js` measures the SVG greeting. The camera in
`scene/opening-plan.js` uses 7.2 screens of travel (5.1 on touch or narrow screens), which
plays for 12 seconds on desktop and 8.5 seconds on phones. The still reel remains usable if
motion is paused or reduced, a photo is missing, or WebGL is unavailable.

## Transitions between destinations

Every transition plays across the whole screen, the old page showing through until the new world
covers it, and each destination is told apart by its **process**, not its colours: in grayscale at
half speed no two look alike. The same process carries you in whether you scroll into the band or
click through to the page (`flight.js` and each process's plan hold the maths, `reach.js`, `opens.js` and each process's own file the drawing):

| Destination | Process |
| --- | --- |
| About Me, Résumé, Contact | **A maze carved by depth-first backtracking** from the click (a random spanning tree, carved on the CPU by `carveMaze` in `lerp.js`): corridors open down long winding passages and back out of dead ends, inked at their walls, and last the walls fill with paper; the ink fades in reverse order. |
| Science | **Resonance**. The printed wave from About Me lifts into two opposing currents. Their collision throws sparks into three tilted orbits. The orbits turn together and flatten into the disk of a newborn star. Its light spreads into the live sky. |
| Racing | **Gravity**. Supernovae leave clouds of gas that gather into drops and freeze. Strands of ice spiral into the bright disk around a black hole. The surviving fragments slow into grains of rubber as the disk stretches into a running track. Streaks of light lap the bends and cool into white lane markings. |
| Outdoors | **The mountains rise** begins with the running track. The bends unroll into the legs of a wooden easel. The straights form the upright, rear support, crossbar, clamp and ledge. The infield turns over to reveal linen. Two brush sweeps lay down wet pigment in the sunlit studio. It spreads along the valleys and ridgelines until the brushstrokes resolve into forest and granite. A single flight climbs out of Franconia Notch, banks around Lafayette as the snow arrives, crosses the Pemi in the spring thaw and looks past the Twins toward Mount Washington in summer. As the view lifts to the north-up map, water catches the light, gold contours climb the slopes and the Pemi Loop and the 48 appear. The lines straighten into the window’s came. The last sunlight crosses the glass and the summits glow red in the order climbed. A click sends molten lead out from the point of contact along the same came. |
| Photography | **Sidereal** starts at blue hour. The White Mountains bank gently under Alex’s photograph of the Atacama sky. The stars trace short arcs into an aperture. It closes and opens. Film slips out of the camera. The same sky develops in frame 01. The strip unwinds, then the twelve gallery photographs lift free. |
| Chess | **Living ink** spills from all twelve photographs in two sweeping rows, three on portrait screens. Sixteen submerged plumes supply the entire chess set. The b8 knight takes shape in liquid carbon. A reflection crosses its eye. The camera passes its muzzle, climbs over the queen’s coronet and looks down on the king’s cross. A left bank through the pawns opens the view onto a scattering of carbon and ivory pieces. The first knight is already on its way to b8 while the last pieces are still forming. Pools of ink spread into squares under the arriving pieces. The camera sinks with the board until it settles on rippled sand. The sand becomes the paper under the live Scotch Game. |

**Clicks** (a menu item, a band, a reel frame, a next-page card) usually cover in 1.3 s and reveal in 1.2 s.
Escape or a click skips to the end. **History steps** roll fog in and out in the destination's
colours (0.9 s each); **back to the homepage** still folds the page into its band.

**What it's made of.** Each band on the homepage has an information button in its corner (a native
popover) listing the algorithms behind its world, its live piece and the transition into it.
Science lists every algorithm on the site, by field (`#algorithms`). Both come from one file,
`science/page/algorithms.json`.

## Seams

With motion on, each seam has a stretch of page of its own, its **hold** (`home.js`, `HOLD` in
`lerp.js`). The renderer draws a full screen from the start. Scrolling reveals it from the
foot of the screen over the first 0.95 screens of travel. Science starts to scroll in
with 0.75 screens left, while Outdoors enters with 0.06 screens left. Racing, Photography
and Chess wait in place under their transitions and surface as the holds end (`HELD`).
Each transition has its own pacing curve (`cosmosEase`, `glassEase`, `folioEase`,
`darkroomEase` and `inkEase`).

- **One process each.** Each seam runs its destination's process (above); the upper world comes
  apart into its own units, which fly, flow and settle into the lower world.
- **Pure function of scroll.** Progress `p` (0..1 through the hold) maps to `P = transitP(p)`, and
  each point flies while `P` passes its arrival (`flightAt`, `vortexOrbit`, `layerA`, `filmU`).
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
| About Me → Science | Resonance | Three impressions of the 224 printed marks and a dust field. A few flying crystals carry the star positions. | Two opposing currents meet. Three tilted orbital planes open out, turn together and collapse into the star’s disk. Its light reveals the live Science band. |
| Science → Racing | Gravity | Drops, shards and thermal trails share the projected orbital plane. | Supernova ash condenses and freezes. Gravity draws the shards into the disk. Nine luminous edges become the lane markings. The same stadium surface stays on the page as it settles. |
| Racing → Outdoors | running track to easel, then paint into four seasons in the White Mountains, then art glass | none. A worker decodes the local USGS elevation and water grids and plans the splashes and camera together | Each ray meets the same surface in every season. Snow and foliage follow elevation and exposure. The low flight lasts four screens on desktop and 2.5 on touch. The ascent ends directly above the original stained glass. |
| Outdoors → Photography | Sidereal | The White Mountains, the Atacama Milky Way, a camera and twelve prints | Scroll distance controls the turn of Earth, the aperture and the curl of the film. At 0.6 screens per second the hold lasts 20 seconds on desktop and 10.286 seconds on touch. The prints settle into the live gallery in either layout. |
| Photography → Chess | Living ink | All 128 finite drops feed sixteen spreading ink blooms at three depths. A worker prepares 8,192 desktop / 4,096 phone fixed-mass parcels at 96 times. Instanced surfaces and bounded volumes render the history through all 32 pieces. A separate pigment ledger drives their 64 squares. | Narrowing streams pinch into falling drops above the pool. A liquid knight catches a single glint of light. The camera rises over two forming crowns and banks down between the pawns. Each piece follows its own current toward its square as the camera pulls back. The last pieces take shape while the first ones land. The surface stays overhead as the board and camera descend to the sand. The board occupies the same space as the live game throughout the change from sand to paper. |

Each WebGL world also sweeps a prismatic sheen across itself once, the first time it scrolls in.

## How it works

- **Homepage.**
  - `static/site/home.js` registers scene hosts:
    - the hero and the opening flight, with mode 7 for fallback and previews inside the reel;
    - one per band (its world, mode 0);
    - one per seam (mode 6), full screen and held while in its hold.
  - It also runs:
    - the reel previews;
    - the bands' arrivals;
    - each band's piece (`race-pace.js`, `skyline.js`, `sims.js`, `previews.js`);
    - the header's ink.
  - Per frame it reads `scrollY` and nothing else from the layout; the layout is measured on resize.
- **Scene.** `static/site/scene/scene.js` owns a fixed canvas behind every page that survives router swaps. The shader is in `static/site/scene/glsl/`:

  | File | What it holds |
  | --- | --- |
  | `opening.js`, `opening-flight.js`, `opening-silk.js`, `opening-threads.js` | In color, from the reel and silk to the glass pen, handwritten greeting and airmail envelope |
  | `house.js` | Paper and the reel’s destination previews |
  | `ink.js`, `glacier.js`, `cosmos.js`, `folio.js`, `darkroom.js` | The worlds |
  | `seams.js` | The plain seams (reduced motion, and while the transits compile) |
  | `flight.js` | The processes' maths, shared by every transition: the vortex, the panes' sweep and curl, each point's flight, the swirl, and the plan texture |
  | `reach.js` | The core of the original vortex used for clicks and fallback |
  | `vortex.js`, `resonance.js` | The currents, the three impressions of the wave and the tilted orbits they draw. The renderer and the landing lookup are in `scene/vortex.js` and `scene/vortex-plan.js`. |
  | `easel.js`, `paint.js`, `peaks.js` | The track becomes an easel. `scene/easel-plan.js` computes the arc curvature and projects the canvas. Paint and the flight share the same terrain and October pigments. |
  | `afterimage.js`, `sidereal-motion.js`, `star-field.js`, `glsl/sidereal.js`, `glsl/reflex.js`, `glsl/reel.js` | Sidereal, the turning mountains, the galaxy folding into the camera’s aperture, curling film and twelve settling prints |
  | `lens.js` | The click into Photography and the **Circles of confusion** WebGL fallback when Sidereal is unavailable. A simulated 50 mm lens turns lights on the glass into discs. A seven-bladed iris stops down to a sunstar. Red pools rise in the order the summits were climbed and add up to the safelight. `lens-worker.js` prepares the lights from the Outdoors plate using `lens-plan.js`. |
  | `ink-material.js`, `ink-material-light.js`, `ink-impact.js`, `unmix.js`, `plume.js` | Mass-based ink reconstruction, shared piece anatomy, finite drops, overlapping waves, the perspective pool and abbreviated click bloom |
  | `board3d.js` | Chess's board and pieces, sphere-traced (`board3d.js` and `staunton.js` beside the shader: the pieces' profiles, the camera, the Scotch as a function of time); the tile's and the transition's. The pieces share the study-derived profiles in `staunton-ink.js` and a smooth carved knight volume. `board3d-worker.js` builds their fields without loading the obsolete relief map. Each carries its study under the lacquer, drawn at the device's resolution up to a 4K screen's |
  | `transit.js` | The seams' ground (mode 8): live worlds at rest, snapshots where things move, each seam's process over both |
  | `units.js` | The instanced units (cubes and streamlines, drops and shards, the lens's discs) |
  | `opens.js` | The click transitions (cover, reveal, fog): the maze, the vortex (its cubes drawn over by `transit.js`), the dew and frost, molten lead along the came, the lantern's light stopping down, the ink's bloom into the board |

  Sidereal II uses Alex Crystal’s Atacama night sky photograph (`static/site/scene/data/atacama.jpg`) for both the sky and frame 01. `star-field.js` measures up to 720 bright peaks in the decoded photograph to anchor the trails. An integrated camera move follows the film slot and holds the first frame in view while the emulsion clears. The same exposure lifts into the gallery as its first clickable print, followed by the other eleven. The two camera lighting passes share an optical center and film slot.

  The earlier sky plates (`galaxy.webp` and `galaxy-small.webp`) came from [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851/) by Ernie Wright, NASA/Goddard Space Flight Center Scientific Visualization Studio, with Gaia DR2 data from ESA/Gaia/DPAC. The current transition loads only the Atacama photograph for the sky.

  The canvas buffer drops its resolution when frames run long, and the pages fall back to their CSS art when even that is not enough.
- **Transits.** `static/site/scene/transit.js` takes over each seam whose pair it knows. Each frame:
  - It renders the two worlds over the strip into half-resolution snapshots, refreshing one of the
    two per frame, with the scene's own shader (offset by `uOrigin`).
  - Racing prepares droplet and shard trajectories in `dew-worker.js`. The scroll and click renderers use the packed textures managed by `dew-resources.js`. See [the accretion model](accretion.md).
  - What a seam or a click can work out ahead (Science's landing plan, Racing's drops, the lens's
    lights, a click's maze or lead) is made once and read from a texture by the ground and the
    units; Chess's pieces' distance fields and its card's picture are made once a size, ahead of time.
  - It draws the ground, then the moving units in instanced passes.
  - Only seams on screen do any work, and only rows of units that can be in flight are drawn.
  - The grids coarsen on touch screens and when the resolution governor has stepped down.
  - The programs compile in parallel (`KHR_parallel_shader_compile`) or one per idle moment. Each
    draws a single pixel once it is ready, so the GPU builds its pipeline before the seam appears.
  - The pure maths (`holdAt`, `holdEase`, `transitP`, `flightAt`, `layerArrival`,
    `filmArrival`, `vortexPlan`, `vortexOrbit`, `vortexTurn`, `vortexAt`, `carveMaze` in `lerp.js`) is tested in
    `tools/site/tests/lerp.test.mjs`; Chess's active material history, pigment accounting, independent formation, geometry and idle breathing are tested in `ink-material*.test.mjs` and `ink-anatomy.test.mjs`, its descent and click animation in `plume.test.mjs` (with `seabed_look.mjs` measuring light and color on the approach to the sand), and its board (`staunton.js`: the pieces' profiles, the camera, the
    Scotch) in `board3d.test.mjs`.
  - **Performance.** Measured in headless Chrome on an M1 Max at DPR 2.
    - Scrolling the whole page both ways (about 30 s each way at 1440×900): 4,048 frames, none over
      20 ms, no long tasks, full resolution. At 2880×1800, 3 of 8,051 frames over 20 ms.
    - Each of the original six click transitions at 1440×900 and 2560×1440: at most one frame over 20 ms (the
      page swap). During a click the buffer is capped at about 6 megapixels.
    - Living ink is measured separately with actual elapsed GPU queries (`ink-material-check.mjs`) and animation-frame cadence (`seam_perf.mjs --seam ink`); these numbers are not interchangeable. The loader warms the material, body and water passes before first entry. Resource accounting includes every ink-owned target. At rest Chess draws the existing board texture. Current recordings and measurements are in `scene-shots/ink-material`.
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
    | `<!--gen:timeline-->` | `about/page/timeline.html` |

  - The registry's `redirects` become small pages that forward old URLs (`/work/` and the old Coding page).
- **Photography.** The Picture Ranker uses the same photo IDs as the complete album.
  Each choice advances a knockout tournament. The two losing semifinalists compete for
  third place, then the finalists face off. `ranker.js` stores the shuffle and choices
  in this browser. Undo replays the bracket, and the top three share the gallery viewer.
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


### Resonance

`cosmosRaw` starts from the inverse of the original `holdEase`. A smooth ramp between
`P = 0.09` and `0.69` adds 0.9 screens on desktop and 0.46 on touch. The storm gains
two turns on desktop and one on touch while the opening and exit keep their scroll
distances. The resulting 5.4 and 3.6 screens take 9 and 6 seconds during playback.

`stormFormation` tracks the two tips, the light at the crown and the width of the
join. The crown lights up as About Me clears the top of the screen. In
`glsl/vortex-formation.js`, both funnels follow the same axis. Their tips touch
halfway down the screen at `P = 0.25`. A spray of sparks marks the contact as
the tips merge. The fragment shader darkens the paper behind the wave. The
header changes ink with that same front.

`glsl/resonance.js` samples the contours of the 224 marks in About Me's
printed wave. One impression rises from the foot of the page. Two more appear
as the currents meet. The three sets of marks turn into inclined orbits while
their common centre moves toward the star. All three planes approach the
same inclination as the disk. `vortexPlan` still schedules one departure and
one landing per cell. The full renderer draws just the crystals carrying
wakes, leaving the centre clear. The fallback uses the full grid.

`stormCurrents` follows the crown, the rotating cube swarm and the lower skirt.
The angle of each filament doubles as a clock for the sparks. Each grain leaves
along a tangent and follows a short arc under gravity and drag. The larger ones
split, passing their position and velocity to both fragments. The renderer samples
each path twice to draw a tapered streak. The cube depth buffer hides sparks on
the far side. If the spark shader fails, the polished cubes and wind still draw.

`stormPlan` inverts the destination map to find the source cube for each of the fourteen
supergiants in `giants.js` (eight below 700 CSS pixels). The same landing time controls
the final glint on the cube and the light at the star’s position. These cubes have
priority when the renderer reduces the number of wakes.

In `glsl/vortex-release.js`, the tilted orbits, wind and sparks curl into a disk
around the fourth star. The disk contracts, the core turns blue and a spray
of embers overtakes the spiral. `stormRelease` measures a growing ellipse in
CSS pixels. Its rim bends the unfinished sky, lights each star and casts a
reflection across the Science heading. The wave clears the farthest corner
before the scene hands the whole screen back to the band.

The TRAPPIST-1 experiment scrolls in with Science and runs on its own clock.
As its red star enters the viewport, a second pulse travels out along the
orbits to the planets at their current positions. Dragging
changes that clock’s speed or direction. Motion off and reduced motion bypass the
transition and freeze the compact plot. A missing experiment leaves the still in
place. The checks in `tools/site/cosmos_check.mjs` and `cosmos_fallback_check.mjs`
cover the storm, the release and the fallback paths.

### Ink under the darkroom surface

The gallery and ink share the tilted print positions in `mountain-print.js`.
The prints inherit the gallery's scroll velocity and coast to rest along
a cubic Hermite curve. The lower edges soften during the lift. Pigment
pools in hanging lobes, with different amounts of adhesion across each
print. As the wet front climbs, the lobes draw out narrow necks that pinch
off at different times.
Each row falls toward the projected waterline at its own time of impact.
The twelve photographs supply sixteen streams, with four exposures each
contributing a second stream. The snow seam in p33 stays in a separate
crop as its dark fold enters the first plume. The images share the airborne
texture until submersion. If the collection is incomplete, that visit uses
the original airborne ink. The surface currents meet the inlet positions on
the impact clock. The fallback overhead filter, 128 impact events, perspective pool and water camera
live in `ink-tank.js` and `glsl/ink-impact.js`. Four foreground,
six middle-distance and six distant inlets each have a lead drop with 15% more
radius and seven smaller impacts. Each impact deposits its pigment in the water
and produces a ripple. The leading pigment slows as it spreads into an inverted mushroom.
The current bends each column gently with depth. Only the lip curls back,
so the centre keeps descending as the lens passes it. The near charcoal reaches deeper
than the ivory. Smaller inlets at the rear leave channels of clear water between the foreground heads.
Portrait framing narrows the jets while retaining their plunge depth. The last part of the curl feeds the knight’s muzzle and brow.
Two groups of marked parcels turn under the nose and rise around its rim.
The free cloud is raymarched in tank space in `glsl/ink-mushroom.js`.
The shoulders orbit the stem as they turn under the nose and back over the lip.
Side light catches a fold on the near face before the turn carries it into shadow.
Meeting fronts compress, shear sideways and roll in tangent planes defined in
`ink-cloud-contact.js`. The incoming material paths share this contact field.
A rotating cross-section advects the dye through the lip. Texture samples of folded dye shape its density, and a lightward density probe
reveals overlapping folds. The free pigment at each inlet sets its optical
weight. During collection, the stem and nose bank toward their two receiving pieces on
separate clocks. The stem shortens while the cap keeps its proportions. Light catches the
contracting fold as the receiving stream fills.
The chamber places a silvered, rippling ceiling and soft light shafts above
the darker water. Both projections use the same tank camera. The camera
continues down as the last pieces land, carrying the surface above the frame.
The projection in `ink-seabed.js` and `glsl/ink-seabed.js` places the floor below
the board. Sand ridges grow in perspective as the gap closes. The shader
uses their slopes to light each crest. Refracted light moves across the
pieces and the sand. At contact the escaping water lifts uneven jets of
sediment around the rim. Coarse grains travel out ahead of the fine silt
as the ridges blend into the ink washes and paper grain replaces the sand.

Adjacent parcels share a fold as they descend. When their destinations differ,
both ends of the fold contract toward their own parcels as gathering begins.
The pigment then travels with the two receivers.

In `ink-assembly.js` each piece has its own intake, final deposit, departure
and landing time. Currents of carbon and ivory cross at different
depths. Each pair from the same plume turns in opposite directions.
The first wash spreads through the whole anatomy. A greedy spacing
pass over the core parcels supplies the thin tips and the broad base
before the heavier sheets curl in. The knights gather head first.
The queen exchanges part of her last splash for earlier pigment from
the same plume’s pawn. Both keep their mass. At P .814 the knight has
collected 76–78% of its pigment. The ivory queen has about 84% at
P .837. The f8 bishop reaches roughly 89% at P .851 and the f7 pawn
and b1 knight each pass 92% by their close views. Each piece
banks around its neighbours along a separate arc, adjusted for portrait
screens. A seeded shuffle scatters the unoccupied squares between
arrivals. Each occupied square sets shortly before its piece lands.
A rewind retraces the same paths.
The board reaches its final screen position as the camera descends.
Each plume belongs to one file and pigment. Its two receivers are the back-rank
piece and pawn of that color. Its four square receivers are the four squares of
the same pigment in that file. Square pigment is reserved when the sources
are prepared, in addition to the piece quota. Each source retains its share
until individual square flows begin. During preparation, the worker selects a
persistent parcel in a dense part of the issuing plume for each square. A
translucent sheet peels from that parcel, carrying the column's photographic
folds toward the board. Four rounded corners emerge while the pieces beside
it are still taking shape. Its front slows against the board plane, mounds up
and spreads sideways until four wet corners meet the adjacent cells. The
perimeter stays in place as light moves across its meniscus and the current
turns inside. The paper fibers and wash granules come from the board's own
material coordinates. Their local absorption times determine where the wet
highlights give way to the final grain. The frame starts to extend from each
seated edge while its cell is still wet. Tournament silhouettes share the crowned, mitred, castellated
and turned profiles used in the generated Chess replay sprite.

`ink-material-plan.js` prepares one material history in a worker. Each parcel has
a fixed mass, color, source drop and receiving piece. A coarse three-dimensional
pressure-projected velocity field perturbs descending, folded plume coordinates.
Bounded artistic gathering guides bend this same material into irregular growing
bodies. This is a reduced graphics model, not a Navier–Stokes multiphase solver.
The pressure solve guides motion; it does not add or remove pigment.

For portrait layouts, pigment mass and the dense-material reference density are
both scaled by 1/min(1, aspect)². This compensates for the smaller piece volumes
without shortening the plumes. Geometry uses M/ρ and density relative to that
reference; optical integration uses physical pigment density. Source, color and
receiver ledgers scale together. The normalization is applied after allocation
and scheduling, preserving the packed paths and their timing exactly.

For a parcel of mass m and attachment fraction a, the ledger records m(1 − a)
as free pigment and ma as attached pigment. During approach the renderer moves
an increasing share of the free core onto its receiver's finer grid. This lets
the folds describe the piece while a thin outer veil stays in the plume.
The per-color ledger satisfies M_air + M_free + M_body = M_source for piece pigment.
The tile reserve is accounted for separately across its airborne, plume, collecting and deposited states. A body's collected fraction is the mass-weighted
sum of its parcel attachments. Its early volume is M/ρ; shape guidance uses
the collected fraction M/M_target directly. Each parcel's attachment already
uses S(x) = 6x⁵ − 15x⁴ + 10x³, so applying a second easing to the mass fraction
would compress the visible shape change. Guidance moves
existing material from broad lobes toward anatomy. A final reference-density
correction is restricted to locations supported by actual material; it cannot
turn an empty target into an opaque piece. The board and formation share the same
profiles and smooth knight cheek, neck and muzzle section.

Successive folds travel through the receiver's anatomy. A muzzle-bound fold
rises through the knight's chest, crests the brow and turns out into the jaw.
In the rook, each upper path ends in a crown tooth, leaving water in the
notches. The renderer integrates dyed walls through the occupied depth.
Two RG16F volumes store the moving density and transport of cohesion,
and the final density and density-weighted arrival time. Centering arrival
times around P .83 keeps short intervals precise. Division takes place after
spatial filtering. The age of that ink, local concentration and cohesion
jointly control how the edge contracts, the folds slow and the wet
reflection sharpens. For the b8 portrait, `glsl/ink-knight.js` samples moving
carbon at ten depths through the deposited head, then drains a wet front down
the neck. The reflection follows the actual carved eye. Scroll controls
the glint separately from the breathing current, so a pause cannot repeat it.
For the other pieces, `glsl/ink-material.js` takes up to 40 samples
through the curling pigment along each ray. Light can pass through
a thin wall of ink while the denser folds behind it set. A pair of
silver highlights in `glsl/ink-current.js` follows the advancing edge.
The close-up replaces the longer optical integral for its full-strength
frames. The tank and density passes also skip pixels beyond the lens,
defocus and shadow footprints. The clear operations still cover each target
so a direct seek never exposes a stale edge.

There are at most 8,192 desktop / 4,096 phone control parcels and 96 shared sample
times. Packed records contain three unsigned 16-bit positions, three signed
16-bit tangents, cohesion and strain: 16 bytes per key. Cubic Hermite playback
uses shared join tangents. Only four neighboring keys reside on the GPU. Depth
layers and local body volumes are reconstructed caches, with no simulation or
framebuffer trail accumulating during display. A bounded current-position cache
lets connected charts reuse those same sampled positions for bicubic surfaces.
The old live fluid and occupancy
passes are not compiled or allocated by the homepage renderer.

Local plume-head volumes follow the actual free material during collection,
preserving depth after a cloud leaves its impact site. The worker encloses each
oriented kernel's support and solves the bounds together with the voxel sampling
floor. A contraction-tail bound covers any remaining iteration error; the actual
allocated cell count is shared by the worker and renderer, including smaller
texture limits. Frame bounds enclose the neighboring packed trajectory intervals
using Hermite extrema and a rotating-support envelope. Each of the sixteen volume bounds encloses both receiving clocks and the bounded idle excursion. Convex interpolation preserves that enclosure between keys. Ellipsoids
align with the toroidal flow's material tangents,
rather than stretching every core vertically. A bounded
ray integral uses Beer–Lambert extinction, α = 1 − exp(−∫ρ κ(φ) dl), and a density
gradient supplies the normal for overhead light and self-shadow. Absorption-weighted
lighting positions avoid boundaries between ray samples. Concentration and
viscosity are separate: a dark, dense colloid can remain smoky. Each parcel
carries a phase φ, with a small contribution from its own age after impact and
the remainder from its own attachment. For cohesion φ clamped to [0, 1], the
body uses κ(φ) = 55(1 + 30φ³) + 185[1 − smoothstep(0, 0.20, φ³)].
Free clouds and folds use κ(φ) = 240 − 204 smoothstep(.14, .88, φ).
Both start with the optical depth of fresh suspended pigment. As the core gathers,
the body grows denser and the wake transmits more of the surrounding water.
At the tip the descending core spreads across the nose and turns upward around
a lobed vortex ring. The short inlet carries pigment into the bell. The advancing nose slows
while its lip expands sideways and the outer folds roll back. Each
lobe reaches its near lip at a different phase.
The rolling density and its lit crease share a coordinate frame. Each drop also supplies pigment to a thin membrane around the shoulder.
Its free margin lifts and drifts outward in the surrounding water. In open
water, samples of this surface distribute their pigment through overlapping
ellipsoids. Their shallow depth and diffuse margins give an open sheet a
smoky cross section. Its pigment returns to the receiving surface before
deposition into the chess pieces begins.

The shaft uses a periodic 3D dye field and a tiling optical study extracted from
the underwater plume reference. Green carries the carbon jet's measured optical
depth and blue carries finer side-lit folds from a pearl jet. These finer folds
advect along the near wall of the bent feed. When the smoke collects, it blends
into the red channel used by the pieces and tiles. The cap uses two sections of the
black and ivory reference jets, stored as local fold contrast and optical
thickness. Sampling these quantities in the turning flow preserves fine
structure through the plunge. The ray integrates broad extinction through
the volume. The absorption-weighted point supplies the bulk lighting and
shadow, and the curved wall facing the camera carries the finer creases.
Mip filtering integrates details too small for a pixel. Opaque cores retain
their bulk extinction as the thinner fringe transmits the water behind it.
The free slabs retain each pigment's mass and phase moment; body volumes retain
density and its phase moment. Division by represented mass recovers the local
phase before lighting or reference-density correction. Compact cloud volumes use
their source's free-mass-weighted phase, an explicit bounded approximation.
This mean is reduced from the actual current parcel clocks, including individual
idle and departure bounds, rather than read from a global-time preparation key.
Each plume uses 128 balanced half-float bins to limit rounding before its final
reduction.

Empty space is rejected without reducing represented pigment. A small per-source
screen mask encloses every active kernel plus the atlas interpolation footprint.
The eight projected corners enclose the positive-depth perspective footprint
throughout immersion. Both free columns and receiving bodies include the
reconstruction filter in their bounds. The primary rays visit the centers of
the actual atlas slices. Gradient and shadow queries interpolate between slices.

Thin folds use connected material charts, with their pigment excluded from the
cloud and projected-curtain passes. A fixed concentration profile reaches zero
smoothly at the chart perimeter. `ink-material-membrane.js` shares the profile
and its analytic integral between preparation and rendering. Initial cell mass
is proportional to that integral. During display, column density is the cell's
free mass divided by its current surface-area Jacobian, multiplied by the
normalized profile. Stretching makes a fold thinner; compression makes it denser.
The edge is therefore a concentration gradient, not an animated opacity mask.
During collection, four profile-weighted packets transfer each cell into the
receiving volume. Positive Gaussian quadrature matches the profile's first four
moments on each axis, so the tensor rule preserves the bicubic surface's first
moment. The packet positions move from that surface to the original parcel path
with a quintic clock, converging to the same final reference support. Any cubic
deposit weight outside the bounded receiving atlas stays on the free sheet;
it is neither discarded nor clamped to the atlas edge. This is a conservative
transfer approximation. The finite packet spread and tessellated surface still
have measurable residual differences, reported by the spatial-transfer audit.
Clouds, folds and occupied bodies use the same underwater lighting; departing
pieces acquire the board's lighting continuously before their exact handoff.
The final flight reuses the board's visibility, shadows, ambient occlusion and
surface finish, with current landed neighbours and the incoming piece's actual
destination. This lighting state is separate from the board's drawing cache.
The occupied-body field remains the same through full collection. Fine-feature
marching is guided smoothly toward the shared target distance field near the
endpoint; it never creates coverage where deposited material is absent.

Camera position follows scroll. During submersion, the precipitation clock samples
the early part of the parcel history so there is clear water beneath the tips.
Once submerged, elapsed time advances that history toward the mature plumes
even at fixed scroll. The crest of each new surge moves down the core, around
the nose and back up the rim. Its displacement affects the pigment silhouette
as well as the fine fold shading, and continues at mature length.
The first clouds meet as their skirts widen. The feed stays anchored to the
print. Its tangent steers the lip, and the material plan samples the same
moving lip when it starts the wakes that supply each sculpture. On mobile
the longest-lived parcel on each outer fold carries its front face so that
the fold stays visible while a piece draws away the other parcels.

Scrolling toward collection brings the material back onto the board's
timeline. During piece formation, a damped nine-second breath retraces up to
.008 progress units of the prepared history. Each body's collected-mass curve
limits its excursion to six percentage points. The folds inside each receiver
and wet square follow a second, 16-second circulation. Its phase follows
scroll during gathering and advances with elapsed time while parked. On
resuming, the turn rejoins its scroll position over at least .06 units of
travel. Longer phase offsets get a wider interval to preserve the direction
and pace of the moving ridge.
Motion off and failed
float rendering show the finished Chess scene without its long hold.

`ink-material.js` owns worker cancellation, transferable records, incremental
uploads, the bounded reconstruction targets and shader preparation. Background
preparation includes this work and its warm-up fence. The material and water caches,
including air, ripples and reflection, use up to 32 MiB on desktop and 16 MiB
on phones. Higher-capacity desktops resolve the visible dye through 3840 × 2160.
At large output sizes a separate layer stores the material coordinates at the
first substantial optical crossing. The full-resolution display pass uses that
chart for the fine photographic texture and its extinction. The chart variance
attenuates this detail where different plumes overlap. The overhead window casts a soft
shadow through the water. A small filtered texture integrates the widening
shadow from the current pigment, with a shorter reach for newborn plumes.
Changing render scale resizes the display
layers without rebuilding the volumes or restarting the dive.
Phones and constrained desktops use the compact targets.
The shared layout calculator reserves fixed histories and caches before choosing
screen-target dimensions, floors dimensions to stay inside the pixel cap, and
leaves at least 64 KiB unallocated. This accounting covers requested texture and
buffer storage; opaque driver overhead is not a measured part of that total.
The receiver has its own color and depth grid. Once the last local cap has
cleared, its two grids give their memory to the forming pieces and squares.
The cap mask stores the nearest and farthest occupied depth slices in two
channels. The lighting pass skips empty space outside that interval, keeping
the front and back contributions separate where a sculpture crosses the cloud.
Reversing into the plunge restores the cap grids from the same material history.
The two smoke color targets
can use more pixels for fine curls. Both optical studies and the 3D dye field
include their complete mip chains in the same budget. If a study fails to
load the volume still renders with a neutral sample.

The Chess hold releases at P 1.2. Including the lead-in it spans 13.29
screens on desktop and 9.13 on touch. Automatic playback at 0.6 screens
per second takes 22.15 and 15.22 seconds respectively.

On both layouts the first deposits start at P .690, three seconds
from the gallery. The first drops strike over 0.34 seconds on desktop
and 0.35 on touch. Forward travel starts at P .036 during the fall.
The lens enters the water with the first impact at P .082 and clears
the surface at P .645. On desktop this takes the camera from 1.03 to
2.76 seconds. The surface stays level across the frame. Its reflection
and refracted view share the same ripples and small waves.

The streams stay attached to their surface inlets as the near folds
thin into mist. Distant plumes come into view between the two closest
rolls. The gentle turn continues through the waterline, then individual
spirals draw mist into the first contours of the knight and the squares.
The lens reaches 2.33× at P .797 while the camera continues toward
the knight. At P .811 the eye crosses the origin of the flight spline
with matching forward speed and acceleration. The approach from first
deposit to that point takes 3.96 seconds on desktop and 2.72 on touch.
Light crosses the eye of the knight at P .818.

The passage from the knight to the wide view at P .889 takes 8.34
seconds on desktop and 5.12 on touch. The two layouts use the same
bearings at every knot.

The cubic spline in `ink-assembly.js` carries the eye, gaze, bank and
lens along one forward path. The swimmer passes the knight, climbs over
the queen and banks around the king before diving past the suspended
pawns. During the climb, eight threads in `glsl/ink-queen.js` spiral up
the tines of the ivory queen as another winds around the central finial.
The eye advances 8.88 scene units from the flight origin. A shallower turn of the gaze spreads
the pan over the final third of the flight.

In `ink-swim.js` the pieces, dye, folds and forming squares share a
reciprocal distance scale. Its zero is the board plane. The camera can
pass through the field while landed squares stay aligned with the live
board. Geometry behind the eye is clipped. Fourteen wisps in
`ink-banks.js` hang at different depths along the route, with the last
three behind the dive and the turn. Eighteen outer rolls of carbon
and ivory extend the field along both sides. They keep their positions
in the water as the camera passes and dissipate by P .928. The shader
packs four rolls’ optical parameters into three uniform vectors.

Each piece follows a single arc from the eddy where it forms to its
place on the board. Between P .849 and .872 the eddies start moving
while the pieces still gather their last folds of ink. The arcs in
`ink-field.js` use elapsed scroll distance to keep the motion continuous
through the camera turn. The board starts tracking toward its final
position at P .868 and reaches its landing alignment at P 1.04.

The two curls in `glsl/ink-entrainment.js` shade the water drawn in
by each collector at two depths. They follow the receiver, sample the
existing volume of folded dye, and contract as local pigment collects.
The front and rear optical targets split them at the carving's depth.
They add no simulation particles or persistent image buffers.

Two sheets of pigment unfurl beside each sculpture. One travels beneath
its foot and meets the board just before the piece settles. The other
peels away from its shoulder into an unoccupied square. The first 18 folds begin
opening between P .707 and .773 as the near pieces take shape. All
64 sheets travel toward the board during the turn. Their corners
spread to the edges on contact. A fixed seed keeps the
interleaved arrivals consistent when scrolling back through the shot.

The background shader traces rays to the bubbles, suspended particles,
overhead light and far wall at different depths. In the close pass the
renderer solves the inverse projection at every occupied depth slice,
splitting the volume in front of and behind the nearest surface. The simulation
keeps its original coordinates and mass throughout.
The camera levels at P .889 and keeps widening
through P .935 as the first squares land. The approach to the floor overlaps
the last flights. At P 1.094 the eye moves ahead of the assembled board.
The board drops into the sand at P 1.14. Its downward speed transfers to a
brief camera recoil while the board stays planted. The camera settles by
P 1.165 and the sediment clears by P 1.189. The sand blends into paper
from impact through P 1.196, just before the live game takes over.
Click navigation keeps its own choreography.
The worker receives the page's versioned planner and cache-helper URLs. Its fresh
module map revalidates the bounded static dependency graph before importing the
planner, preventing an old cached anatomy module from breaking a new preparation.
The renderer keeps up to two material shaders linking in parallel and reflects
one completed program per preparation step. Each warm-up pose gets its own
step before the readiness fence. A transient context loss discards that work
and restarts preparation on the restored context.
An interrupted worker, missing reflection, failed ink shader or unsupported float
target selects static Chess and removes this hold while other scenes remain usable.
That selection persists through graphics-context restoration, so recovery cannot
allocate a hidden live ink scene behind the static presentation.

Numerical checks are in `tools/site/tests/ink-material*.test.mjs` and
`tools/site/tests/ink-membrane.test.mjs`. The browser
checks are `ink_live_check.mjs`, `ink_fallback_check.mjs`, `handoff_check.mjs` and
`seam_perf.mjs`. `ink_film.mjs` records the actual opening through arrival,
stationary breathing and reverse playback. For isolated studies, run
`node tools/site/ink_sculpture_study.mjs --study material --out /tmp/sculpture`
with the local site running on port 8100. Use `--study ink` for the
two plumes or `--study flight` for the neutral camera rehearsal. Each
study saves a numbered JPEG sequence. Evidence and reference images live
under `scene-shots`; measured results must be distinguished from visual goals.

The sixteen whole-column volumes use up to 40³ cells on desktop and 28³ on
phones. Each free cap also has a dense local grid aligned with the nose's
tangent. The renderer integrates the radiance of the turning lips at their
actual depths. The smallest phone cores have limited room for separate folds.
White ink also has less visible interior contrast than black ink. The recorded
films and rank contact sheets show both effects at the actual presentation size.
