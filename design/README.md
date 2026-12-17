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

Scroll or choose **Play the page** for **In color**. The red and teal corners of
the label lift first. Six stripes unfurl into silk ribbons, sweep through a single
loop and draw tight into a glass pen.
Its nib writes “hello” and the last stroke reveals a sheet of ivory paper. A pullback
shows the note tucked into an airmail envelope. The letter slips free and fills the
screen. The greeting stays on the page above the live About Me link. Clicking the
reel’s About Me window still takes the shorter maze route.

The ribbon meshes start on the three cubic curves printed on the label. At
opening phase .085 the ends curl up, casting a shadow on the paper. The teal
edge leads the bend. As the camera turns to look along the loop around .23,
the six crests pass through view in sequence. The desktop framing leaves room
above the loop for the navigation. A depth texture controls focus and shadows.

The free ends taper together before they swing back into view. A glint runs
down the gold thread to the point around .33 and lights the engraving on the
nib. Each ribbon winds around one sixth of the shaft, turning its weave into a
raised glass flute. The loose threads take the same path. The shaft, split nib
and contact shadow follow the same moving point. The mark on the nib also
appears in the wax seal.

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
  | `scene/order/` | Photography to Chess. The gallery, water, forming pieces, individual squares and landing share one scroll position. |
  | `board3d.js`, `glsl/board3d.js`, `staunton.js`, `glsl/plume.js` | Chess. The live board and the mask for opening the Chess page. |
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
  - Photography to Chess draws on two separate canvases managed by `scene/order/mount.js`.
    The same viewport measurements drive the passage and the live board.
  - It draws the ground, then the moving units in instanced passes.
  - Only seams on screen do any work, and only rows of units that can be in flight are drawn.
  - The grids coarsen on touch screens and when the resolution governor has stepped down.
  - The programs compile in parallel (`KHR_parallel_shader_compile`) or one per idle moment. Each
    draws a single pixel once it is ready, so the GPU builds its pipeline before the seam appears.
  - The pure maths (`holdAt`, `holdEase`, `transitP`, `flightAt`, `layerArrival`,
    `filmArrival`, `vortexPlan`, `vortexOrbit`, `vortexTurn`, `vortexAt`, `carveMaze` in `lerp.js`) is tested in
    `tools/site/tests/lerp.test.mjs`. See `order*.test.mjs` for the passage,
    `staunton.test.mjs` for silhouettes and `board3d.test.mjs` for the live game.
  - **Performance.** Measured in headless Chrome on an M1 Max at DPR 2.
    - Scrolling the whole page both ways (about 30 s each way at 1440×900): 4,048 frames, none over
      20 ms, no long tasks, full resolution. At 2880×1800, 3 of 8,051 frames over 20 ms.
    - Each of the original six click transitions at 1440×900 and 2560×1440: at most one frame over 20 ms (the
      page swap). During a click the buffer is capped at about 6 megapixels.
    - `node tools/site/seam_perf.mjs --seam ink` measures the Photography to Chess chapter.
    - `tools/site/seam_shots.mjs` photographs a seam at chosen moments of its clock.
    - `node tools/site/order_check.mjs` checks the gallery, the full chapter and the live board.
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

### Ink finding order

The Photography to Chess chapter starts on the visible gallery and ends on the
live game. Its camera, sources of pigment and 96 moving objects all take the
same scroll position as input. The player covers 9.6 screen heights in 16
seconds at the usual 0.6 screen heights per second. `ORDER_SECONDS` in
`static/site/lerp.js` sets the playback length. `ORDER_SCENE` holds the original
17.4 seconds of animation. Multiplying scroll progress by its duration keeps
the ink, camera, lettering and landing in sync at 1.0875× speed.
The table and `seam_shots.mjs --seconds` use elapsed playback time.

| Chapter time | What to look for |
| --- | --- |
| 0–1.95 s | The sunset print feeds carbon at 1.12 s, then its neighbour feeds ivory at 1.31 s. The camera stays level until the tray passes overhead. |
| 1.96–2.85 s | Two slower currents enter above the left and right edges. The first pair of plumes opens into a channel. |
| 2.85–4.55 s | The camera sweeps right, low over the turning sheet of e5. The e2 pawn rounds out ahead of the climb. |
| 4.55–5.98 s | Look up under the muzzle of the g1 knight as the h8 rook grows on the right. |
| 5.98–6.8 s | The lens pitches down before the camera reaches the crest. The battlements pass under us as we bank left. |
| 6.8–8.64 s | We descend diagonally past the f1 bishop and d8 queen. The c7 pawn comes into view below them. |
| 8.64–10.67 s | The e1 king and c8 bishop rise together. The camera swings right around the king, climbing again as it turns to look back. |
| 10.67–14.36 s | The pieces converge above the lower layer of squares. Their separate arcs carry them around one another on the way home. Low clouds spread beneath the board as it lands. |
| 14.36–16 s | Sand rolls out into the paper. The final projection coincides with the live Scotch Game. |

In `passage.js`, `route` describes the path in board squares. The climb and
descent each span nearly four squares vertically. At startup `dolly` measures
each arc in 24 steps. A second cubic spline controls distance travelled over
time. Move a row marked `guide` to reshape the bend without adding a speed
cue. The independent `gaze` curve lets the viewer see into each turn a little
early. Both position and aim have continuous velocity and acceleration
through the bends. The portrait camera eases back along the viewing direction
to hold both silhouettes in frame.

Keep the formations in world space. Only the two late entrances start relative
to the upper edge of the lens, at distinct depths. Each advances from rest.
The folds follow the tip and the columns detach from the framing as the
camera turns right. Keep them until both ends have passed behind the eye.
Reversing the scroll retraces the entire path.

The scene lives in `static/site/scene/order/`. These are the places to change
the shot.

- `mount.js` prepares the scene as the gallery approaches, maintains the two
  canvas layers and returns control to the band at either end. The still
  gallery and live board remain usable when motion is off or rendering fails.
- `prints.js` samples broad tones from each gallery crop. A lookup table of
  the darkroom lighting shades each changing cross-section of liquid. The
  reflection uses the same plate, clipped at the waterline shared with
  `ocean.js`.
- `passage.js` determines the camera path, when and where each piece and tile
  forms, and how it travels to its final square. Its last view uses the live
  board rectangle supplied by `home.js`.
- `currents.js` supplies the plumes and threads. `light.js` shades the water,
  ink and sand. `matter.js` shapes the incoming material on the surfaces of
  the tiles and the pieces built by `sculpt.js`. `ocean.js` draws the scene
  with instanced WebGL2 geometry.
- `wash.webp` stores the plume textures. The commands in `tools/site/wash.cpp`
  regenerate it. Rebuild the pages after a change so the import maps include
  the current versions of the atlas and shaders.

`node tools/site/order_check.mjs` runs the actual page in Chrome. With a
local server running, use `node tools/site/seam_shots.mjs --seam ink
--seconds 1.12,2.20,4.44,5.41,6.58,7.25,7.87,9.03,10.44,14.36 --size 1440x900@2`
to inspect the landmarks. Repeat at `390x844@3` for touch framing. The unit
tests in `tools/site/tests/order*.test.mjs` also check the camera, the supply
of ink to each object, the silhouettes, reverse travel and alignment with
the live board. The separate link into the Chess page uses the live board
texture and its piece mask in `glsl/plume.js`.
