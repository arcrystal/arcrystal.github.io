# Six views

Each chapter ends on something the reader can use. The section title opens
the full page from the top. A second link leads straight to the example.
Scroll on and the illustration becomes the first frame of the next chapter.

| # | Section | Reading paper | Day | Night | Type | At rest |
| --- | --- | --- | --- | --- | --- | --- |
| 01 | About Me | Butter yellow | `#FFF3B8` | `#241D09` | DM Sans | A red train on a Boston bridge. The caption links to the essay on rubber tires. |
| 02 | Science | Blue | `#DCECFB` | `#04080F` | Unbounded, JetBrains Mono | A rotating quasar introduces scientific discoveries and emerging technology. |
| 03 | Racing | Apricot | `#FFEBCE` | `#261911` | DM Sans | An eight-lane track with links to the race log and the Birkie. |
| 04 | Outdoors | Fern | `#E2EFDB` | `#0F1913` | Cormorant | A selectable skyline in climbing order over a geographic map in stained glass. |
| 05 | Photography | Safelight | `#FBE4DC` | `#0B0A09` | DM Sans 300, JetBrains Mono | Twelve numbered prints. A photograph of Mount Fuji and one of a deer lead into Japan. |
| 06 | Chess | Wisteria | `#EEE9FC` | `#19152C` | Shippori Mincho | The Scotch Game stops after 3. d4. The reader can play Black’s reply or replay the opening. |

## Daylight and night

The cover starts on graph paper, near white by day and deep teal at night.
One corner lifts into a wave of glass. The grid rolls into a shell,
fans out and folds into the Boston skyline at sunrise. The six marks above each
title follow the reading order of the six plots. The raised mark shows the current
chapter. The circle and its fine graduations recur at different scales,
from the sun behind the Boston skyline to the shutter under the glacier print.

The moon or sun beside Motion switches the whole site. First visits follow
the device. The small script in `tools/site/build_pages.py` reads the saved
choice before first paint. The persistent header in `static/site/chrome.js`
keeps it through page turns and listens for changes from another tab.

`static/site/palette.css` sets both reading palettes. In daylight the
Science sky, Outdoors glass and Photography paper carry dark lettering on
sky blue, spring green and coral. At night pale lettering returns over
the deep sky, forest and safelight. The Science instruments keep a dark
ground for faint points of light. The theme also reaches the opening and underwater sand, so
a change of light leaves the camera and the scroll position in place.

### Light through the six homepage transitions

Follow a reflection as the material carrying it changes. In daylight a wide
source picks up the shape of a surface. At night the same turn catches a
much smaller light. Both views reach their brightest moments on the same
frames. The player, scroll distances, cameras and reading intervals are shared.

| Destination | Daylight | Night | Watch across the join |
|---|---|---|---|
| About Me | A cyan reflection crosses emerald glass. Rings of gold spread across butter yellow paper. | Violet and mint curves glow against deep teal. The red train crosses the bridge in bronze light. | Follow a gridline from the wave through the spiral to the vertical edge of a tower. |
| Science | Amber water deepens to indigo. A pocket of cobalt keeps the copper beam visible against the returning blue sky. | The warm train windows reflect in dark water. Gold and turquoise catch successive folds in the wind. | The reflection curls into the poles. The last sweep leaves the live pulse in phase. |
| Racing | A blue-white shock darkens the daylight sky. The sun contracts to a pinpoint in a platinum mirror. | The first shell lights the dust from within. The eclipsed rings break into two gold streams. | Follow the last hot glint over the infield, into the first lane and across the white start line. |
| Outdoors | A window reflects off wet paint and snow. Warm light slips through the saddle during the thaw. | A smaller lamp gives way to blue hour, with the last warm light on the exposed ridge. | The mapped water catches the sky between ridges. Keep the selected pane as the relief settles. |
| Photography | Gold contour lines become sunlit snow over pale mist. Copper crosses the lens and the emulsion catches the coral light. | Bronze gives way to a rose horizon and cobalt snow. A cool reflection travels along the perforations of the camera leader. | The summit eclipses the sun. The first star catches the same rays before four stars pass through the pupil. Fuji and the deer land together. |
| Chess | The prints melt into the water. Ivory mist gathers in the light above a violet seabed. | Silver catches the crests of the carbon ink as it hardens from the foot to the crown. | The gallery stays behind the moving waterline. The sand loses its last overhead reflection at the strike, then rises into four dunes. |

The opening carries one continuous strip of shade under the masthead as
the plot grows past it. The lettering and its backing switch inks together
on the plot's clock. The other holds use `scene/header-light.js` to choose
the lettering over each material. Soft light behind each group of letters
lets the moving picture reach the top edge between them. The shade retraces
the same curve on the way back. Look above the gold current in Science to
check that the top of the frame never flashes as the lettering changes.

During Photography the twelve prints already cast their gallery shadows
before the links take over. The drawing subtracts the shadow contributed
by the live paper as it becomes opaque. At the same time, the underwater
renderer waits for shader links in the background where supported and
builds one piece mesh per frame. This keeps a cold start from doing all
of that work in the middle of one turn of the film.

## About Me

The six studies on the cover are ordinary links. Hover or focus one to
set its drawing in motion. Tap once for a preview and again to follow the
link. Each drawing is inline SVG. The cover and the Boston drawing still
work if the scripts or the graphics context are unavailable.

* `tools/site/plots.mjs` prints the same palette as the live scene from
  `scene/plot-palette.js`. The relief studies come from `relief.mjs`.
  `range_plot.py` reads the local White Mountains elevation grid for the
  view of Washington. `build_pages.py` supplies the links and captions.
* The player and manual scroll share a linear clock. The extra height of
  a narrow cover is ordinary reading space. Pausing motion or requesting
  reduced motion removes the spacer. The illustration and two train
  profiles remain available.
* The paper stays on its own layer. The expanding window clips the
  moving WebGL canvas above it, leaving the six detailed reliefs intact.
  The opening limits the drawing buffer to 1.92 megapixels.

### Critical Angle

The opening takes 19.5 seconds on desktop and 13.93 seconds on touch
screens. Manual scrolling and playback use the same camera. The player
moves at a constant scroll speed. The mesh, bead, camera and light share
a fold clock that gives the breaking wave and spiral an extra 0.39 seconds,
then returns to the original timing before the train crosses the bridge.
The times below are for desktop playback.

1. **0–2.66 s**. The yellow bead rolls down the printed saddle. The
   near edge gives way as the yellow frame expands around the well.
2. **2.66–6.69 s**. The grid turns inside out. The bead banks left
   close to the camera, dives through the opening and climbs the far
   wall on the right. A gold line lingers where it touched the grid.
3. **6.69–9.1 s**. The bead comes up over the right shoulder of the
   wave as it crests at 7.49 seconds, cuts diagonally down its face
   and rounds the trough below the camera.
4. **9.1–13.07 s**. Two ripple patterns interfere. The right edge
   winds into a logarithmic spiral. The bead crosses its ribs as the
   mouth of the spiral swings left, then rolls right across the fan.
5. **13.07–15.6 s**. A ridge launches the bead into the sky. The
   whole fan folds into Boston as the bead becomes the sun. Its
   reflection catches the river as the train approaches midspan.
6. **15.6–19.5 s**. The same city settles into its frame by 17.6 seconds.
   From 16.1 to 19.1 seconds the sun traces the lines of text together
   from left to right. Each ray follows the ink and dims over spaces.
   On stacked layouts the city clears the copy first and writing starts
   at 16.7 seconds. The last 0.4 seconds are already interactive.

In `scene/glsl/critical-angle.js` an angular harmonic shapes three
travelling lobes around the well. The entire sheet lifts onto a 3-sphere
and turns in the XY and WZ planes with a radial phase lead. It projects
from outside the sphere to keep the near wall finite. The wave phase is
measured in the original material coordinates so the rotating grid
cannot sweep across several wavelengths in one frame. The crest
overturns as the lip travels forward faster than the rows beneath it.

Two cubic B-splines in `scene/fold-plan.js` describe the path of the
bead and the flow of the grid through the folds. Each axis maps a grid
coordinate `u` to `(u + f) / (1 + u*f)`. The endpoints stay fixed and
the slope stays positive because `|f| < 1`. Reversing the sign of `f`
gives the grid coordinate under the bead. Six earlier contacts define
the fading gold line. Those marks move with the material and disappear
behind a nearer fold even if the viewer scrolls backwards.

In `scene/glsl/fold.js` the front edge of the coil flares outward and
the trailing corner folds back to keep the inner turn visible.
The shader samples both sides of the footprint to find the slope and sets
the centre one radius above the small contact dent. Nearby grid points
cast rays towards the light to find the bead's shadow. At cue 12.9,
the bead leaves the ridge with its upward and sideways velocity. The
launch accounts for the changing surface normal at the crown. The
ridge recoils as the bead follows an arc. The sky, river and writing
rays all use that same projected sun position.

The off-centre gold inlay turns with distance along the stretched grid.
`tools/site/reel_check.mjs` takes 60 samples per unit of the fold clock.
It holds each fold still to measure travel along the two tangent axes.
The player reads those distances from `scene/roll-steps.js` to recover
the same rotation on a forward or reverse seek. After changing the path,
flow or surface, run `node tools/site/reel_check.mjs --write-roll` against the local site,
then rebuild the pages. The regular check moves the bead away to verify
that the underlying fold stays put. It compares the projected height
and size of the bead on both banks, measures its sweep through the spiral
and checks for stalls, jolts, slipping, loss of contact and misalignment
with the shadow.

`scene/opening.js` and `scene/opening-gpu.js` carry one depth-tested
mesh through the sequence. WebKit starts compiling the shaders from the
homepage head and crops the expanding tile inside the render pass. When
the water shader finishes, the next chapter can start compiling during
normal playback. A fast first scroll or a reversal defers that work until
the camera settles, the shot ends or the viewer selects a chapter.

If a jump reaches Boston before the water shader is ready, scroll still
moves through the curl and rising skyline. The full range returns over
180 ms after the shader finishes. Reversing pauses that adjustment.

`scene/fold-plan.js` reads the rooflines from the About illustration
and sets the camera. Its `foldTime` gives the outer lip more time to roll.
Both renderers use the same clock for the camera, surface and lighting,
returning to player speed as the train reaches midspan.
`scene/glsl/fold.js` deforms one grid with
649 columns and 144 strips. The grid coordinates stay fixed on the
surface through the wave, spiral and launch. Three creases at rows
48, 64 and 80 form the shoreline, the first row of roofs and the foot
of the far towers. The other edge of the sheet becomes the skyline.
Projecting the uprights along the sun’s rays into the framebuffer’s
alpha channel records which parts of the river lie in shadow.

`scene/glsl/charles.js` reflects the camera view in the river and
breaks up the sunlight across the ripples. The bridge and train share a shader
with their reflection. `etch.js` measures the wrapped words and samples
a small ink mask once per layout. Each beam follows the strokes at the
current column until the last glyph of its own line. The same column
clips the live heading, paragraphs and link. At rest the
section keeps the last exposure in its own canvas. Changing the stop
redraws the train and its reflection with the same bridge shader.
The SVG still supplies the drag targets and the reduced-motion illustration.
The sunrise stays in view as the bridge scrolls away into Science.

### At rest

`node tools/site/boston_lines.mjs` derives the curves in
`about/page/boston-lines.svg` and `scene/boston-profile.js` from
`about/page/transit.svg`. Run it with `--check` to verify both outputs.
The article keeps the source illustration.

Drag the stop on the rail or adjust the distance slider. The train
accelerates and brakes at equal rates. The two journeys use illustrative
rates of 1.0 and 1.4 m/s² and an 18 m/s limit. They compare the time
spent cruising with the full trip time. The train returns to its original
position when the reader scrolls on.

### Checking the opening

`node tools/site/opening_study.mjs --verify-only --range 0,1,1001`
compares the WebGL pixels on the way back after releasing GPU resources.
To save the key frames instead, run
`node tools/site/opening_study.mjs --out /tmp/critical-angle`.
Use `--size` and `--theme` for each layout and palette. For a timed run
use `node tools/site/opening_check.mjs --size 1440x900@2 --perf --wheel --resize`
and repeat with `390x844@3`. Both commands expect the local site on port
8100 unless a different address is supplied with `--base`.
`tools/site/reel_check.mjs` probes the opening geometry on the GPU.
The player, fallback and live landing have separate checks in
`opening_check.mjs` and `opening_fallback_check.mjs`.

## Transitions between destinations

There are three ways into a section. Scrolling follows the full chapter.
Opening a link from the cover or a section takes a short page turn. The cards
at the foot of a full article retain the original full-screen entrances.

`static/site/expand.js` selects the route. `turn-page.js` uses the browser’s View
Transition API to match visible objects across the page swap. The default
turn takes 380 ms, a matched example 510 ms and the About illustration
620 ms. The current page stays interactive while the article loads.

| From the homepage | What crosses into the article |
| --- | --- |
| About Me | The bridge drawing carries into the introduction. Its caption takes the train to `#hills`. |
| Science | Explore Science opens the overview. The homepage shows the pulsar edge-on. The full experiment at `#pulsar` lets visitors adjust the viewing angle and magnetic inclination. |
| Racing | The race log opens at `#races`. The separate Birkie link leads to the ski course at `#featured-race`. |
| Outdoors | The selected summit stays lit in `#forty-eight`. A marker links to the outing in the hike log. |
| Photography | The Fuji and deer prints lead to `#japan`. Opening an individual print uses the album’s lightbox on the homepage. |
| Chess | The chosen position carries into the replay at `#opening-scotch`. |

The original article cards open with a paper maze, vortex, freezing drops,
molten lead, a closing iris or ink, according to destination. Skipping the
effect leaves the reader on the requested page. Reduced motion, a paused
scene or a missing View Transition API skips the short animation.

## Seams

The player moves at **0.6 viewport heights per second**. These are nominal
travel distances and times. They exclude loading, travel between chapters
and the reading stops of two seconds at each landing and 3.3 seconds at
the end. `home.js` measures the actual chapter boundaries, including any
extra lift needed to fit the board on a short screen. Coarse pointers and
widths below 700 CSS pixels use the touch timing.

| Chapter | Destination | Desktop screens | Desktop time | Touch screens | Touch time |
| --- | --- | ---: | ---: | ---: | ---: |
| Critical Angle | About Me | 11.7 | 19.5 s | 8.36 | 13.93 s |
| Resonance | Science | 4.8 | 8 s | 3.6 | 6 s |
| Gravity | Racing | 12.45 | 20.75 s | 12.45 | 20.75 s |
| The mountains rise | Outdoors | 9.6 | 16 s | 6.6 | 11 s |
| Sidereal | Photography | 9.6 | 16 s | 6 | 10 s |
| Ink finding order | Chess | 9 | 15 s | 9 | 15 s |

`scene/opening-plan.js` sets the opening distance. The five seams below it
use `holdFor`, `holdAt` and `easeFor` in `static/site/lerp.js`. A hold keeps
the scene at viewport size as the reader scrolls. Its lead-in takes .95
screens, or one screen for Chess. Science scrolls in over the last .75
screens and Outdoors over the last .06.

The four middle chapters use `cosmosEase`, `glassEase`, `folioEase` and
`darkroomEase`. Their eased progress maps to `P` from −.2 to 1.2 through
`transitP`. Chess uses the raw fraction of its chapter. Seeded paths let the
reader retrace a shot. Ambient light and the live experiments can have their
own clocks.

Racing, Photography and Chess finish in place. `HELD` brings in the Racing
text at P 1.08–1.18 and the Photography text at P 1.08–1.17. The Chess
lettering sharpens after the board hits sand. The controls stay out of the
tab order until the corresponding section is ready. Tabbing into a held
section brings its first complete frame into view.

## How it works

Paths below are relative to `static/site/` unless given from the repository root.
`home.js` measures the six plot frames, articles and artwork on layout changes.
`scene/scene.js` owns the fixed WebGL canvas across page swaps.
`scene/transit.js` prepares the shader programs, draws the background and
adds the moving objects in instanced passes. The renderer can lower resolution
when frames run long. The Chess passage has its own two transparent canvases.

The header’s Motion button stores the visitor’s choice in `ac-motion`.
Pausing motion or requesting reduced motion removes the homepage holds.
The six plots, section links, quasar, track, summit list, developed
photographs and board remain accessible. `scene/glsl/seams.js` also supplies
plain boundaries while the transition shaders compile.

`tools/site/build_pages.py` assembles each destination from its
`page/meta.json` and `page/content.html`. The generated race tables, hikes,
skyline, extremes and timeline use the corresponding page data. The
information buttons on the homepage and the algorithms index on Science
share `science/page/algorithms.json`.

### Resonance

The original seeded paper cells still carry the fourteen background stars
(eight below 700 pixels). Each star and chrome drop keeps its trajectory.
Their brightness falls locally behind the measured text and instrument
as the section comes to rest. Racing starts on the same outlying giant.
In `lerp.js`, `cosmosScrollFollower` eases short wheel steps while the
storm fills the screen. The bridge, the landing, large jumps and the
motion player use the exact scroll distance.

- **Leaving the bridge.** The frame, controls and caption fade around
  the sunlit train. In `home.js` the river follows the same measured drawing as
  the arriving train. Gold gathers beneath the windows, blue in the nearer ripples.
  Each current has 224 marks. In `scene/glsl/vortex-formation.js`,
  `fromRiver` lifts the reflections, wind and sparks together from the
  same bow of water. In `scene/glsl/vortex-water.js` a bent gold
  highlight flashes three times. On the fourth beat it draws up a blue
  reflection and the two separate. The translucent folds ride the same
  curves as the sparks. That lift follows the distance the bridge has
  travelled, including on touch. In daylight the bank dips beneath
  the first gold curl so its edge is visible against deeper water.
  Both funnels feed from a broad lip towards a narrow eye. The gold
  stream descends and the blue climbs. Both gain turns as they draw
  inwards. A slower bend passes through each wall, leaving its eye
  centred on the point of light. The bank rises through
  the navigation, which changes ink as the last daylight leaves it.
  The live instrument prepares during the bridge's reading interval.
  `stormTurns` in `scene/vortex-plan.js` winds the reflections, filaments
  and sparks together. The funnels start at roughly a third of a turn
  per second and accelerate to three turns per second as the tips meet.
  The brightest knots trace the last turns, stretching with their speed.
- **Contact, 3.34 s on desktop, 2.41 s on touch.** As the loose sparks
  fall in, the outer turns dim around two bright needles. At P .25 the
  tips meet. Light runs back up the filaments from eye to lip, reaching
  the outer turns as the jets break through. The path of each mark in
  `scene/glsl/resonance.js` bends into a field line, keeping its place
  along the curve. Two additional impressions make the near and far
  sides easier to see. A folded sheet of ejecta races out across the
  equator. Its torn edges shed sparks and light the surrounding gas
  blue above the fold and copper below it. The sheet in
  `scene/glsl/vortex-burst.js` and its light in `scene/glsl/transit.js`
  share the same expansion and inclination. Seen edge-on at P .39 the
  sheet forms a diagonal across the star. The near edge then lifts over
  the camera, exposing its blue underside and a thin copper rim.
  A slower pressure wave follows, catching
  each star in the sky as it passes.
- **Inside the field, about 4–5.8 s.** A close bank carries the camera
  past a ridge in the current sheet. The jets hold the vertical axis
  established by the two funnels. A low view across the equator makes
  the bright patches on the spinning surface travel from limb to limb.
  Short wakes follow them around the star. The larger field arches and
  the corrugated wind turn more slowly around that same axis.
  At normal page speed the core reaches 3.67 turns per second on
  desktop and 4.30 on touch. Gold and blue streams wrap around its
  equator. The inner turns follow the star while the outer ones lag.
  Fragments leave along the tangent they had at launch. Each jet has
  a straight spine inside a twisting sheath of expelled plasma.
  In `scene/pulsar-field.js` the hot inner columns carry pressure fronts
  out through a slower blue envelope. Three surges travel out along
  both poles. The first breaks through the funnels at P .277, the next
  throws off spray during the close pass at P .466 and the last lights
  the wider field at P .672. The magnetic poles carry two shorter
  beams around the surface independently of the jets. Their projected
  length shrinks as they turn towards us. A glint around the star and the
  measured signal both use `signal()` as a pole comes into view.
  The resolve pass lowers the exposure of the
  passing plasma around the core on the inside of the turn. Light from
  the pressure front reaches the sky in `scene/glsl/vortex-release.js`.
  After the last paper faces leave, only the blurred reflection outside
  the front needs a snapshot. At P .81 the entire sky is live.
- **Pullback and landing, about 5.8–8 s.** The beam misses at P .80.
  The viewing angle and magnetic inclination settle at 90° together,
  bringing the next sweep into view at P .91. From P .69 the turn steers
  towards the instrument's resting coordinates. The sky carries the
  star there in one arc while the page catches up. On portrait screens
  the core rises above the heading. A narrow glint crosses the title
  before the live figure takes over at
  P 1.2. Touch uses the same phases in its six-second hold.

`scene/pulsar-model.js` drives both renderers. A single field is visible at
any instant. At release the illustration takes over the exact lens and
orientation, then advances the pole 1.45 turns per second. The surrounding
plasma rotates once per four turns of the pole. Both phases are saved. The
first primary pulse on a fresh visit reaches the observer about .36 seconds
after release. Each turn produces two pulses in
the fixed homepage view. The field, rotation rate, colour and ignition are
illustrative.

#### Three experiments with light

`science/page/observer.html` supplies the shared stage. Only the full Science
experiment adds a signal plot and controls beneath it. `sims/pulsar.js`
saves the viewing geometry and clock for the matching view transition and
history navigation. Without WebGL it projects the field onto a 2D canvas.
`static/site/sims.js` loads the figures independently near the viewport.
Each still and its explanation are available before the module arrives.
The retired fragments now land at the experiment index.

1. **Navigate by dead stars** (`#pulsar`). Rhythm wraps a seeded photon
   sequence onto one period. Position solves up to four noisy line-of-sight
   constraints in two dimensions with a synchronized clock. The uncertainty
   ellipse shrinks with the square root of observation time.
2. **Where did the stripes go?** (`#interference`). Each detection samples
   a position and analyzer output. Sorting and merging reuse these exact
   records. A new apparatus setting starts a fresh observation.
3. **A camera that sees around corners** (`#imaging`). A worker synthesizes
   wall returns from the Staunton knight and backprojects time bins into
   a volume. Only the recovery algorithm supplies the reconstructed points.
   Turning the room exposes the original for comparison.

The model notes, limitations, sources and updated algorithms are on the
page. See `tools/site/tests/{science,optics}.test.mjs` for numerical checks.

### Gravity

Science holds still under the masthead. Both jets curl into the pulsar
and its core becomes the first supernova. The next shocks tear through
the lettering and scatter the chapter marks, link and information
button into the same turning dust. In `scene/glsl/remnants.js`,
two folded walls of slate and pearl gas
expand past dark clouds of ash. Gold and green catch the rims of the folds.
The third shock sweeps past the camera and a final eruption opens a
cavity in the gas. `NOVAE` in `scene/dew-config.js` places seven ignitions
between 0.98 and 3.07 seconds on wide screens and four between 0.98
and 2.95 on narrow ones.

The shocks backlight the same clouds that fill the Science sky. The gas
hides distant stars while the nearer stars move across it. As the shells
expand, they start turning counterclockwise with the future planets.
The inner folds turn faster. Six of every nineteen filaments from each
planetary source feed the star. The others separate early
and gather from all sides of a moving planet or moon. In
`scene/glsl/worlds.js`, `dustTurn` winds both the diffuse gas and the
individual grains into a tightening spiral. Some settle on the cooling
crust. Others stay in orbit between the planets. The last burst of
sunlight moves across this dust as the star collapses. The loose
grains spiral inward through the first two collisions.
For clicks, `dewDisc` and `discGas` form glass drops along the spiral arms.

`scene/worlds-plan.js` sets the sizes and paths of the worlds. Both layouts
have four collisions. Obsidian crust tears first, then the mirror hits the
ringed world. A plume rises from the gas giant and the last small pair
breaks into blue ice. The crystals follow the broken plates around the
near bend and turn gold as they join the disk. The paths are the same on every screen
of a kind, so the debris is too. `WORLDS` in `scene/dew-config.js` sets the
times, and `tools/site/tests/worlds.test.mjs` fails if two worlds that are
not meant to meet come too close.

By day the sky warms from the plane of the disk as it cools into lanes. Gold
comes first, then rose, with blue left overhead until the paper arrives.

The gas spiral, the sun and the black hole share the same centre. The
protostar contracts inside a tilted cloud in `scene/glsl/solar.js`.
Ignition breaks through the last folds and infalling streams raise
arches of plasma. The mature sun swells into a red supergiant. A
shock exposes the white-hot core before the shell falls back in.
The sky starts bending as the last point of sunlight goes out.
The reflection on the platinum world vanishes with the sun. A single
ripple bends the starfield and the swirling dust as the shadow forms.
Over the next 0.59 seconds, paired arcs sweep around the shadow as
its rim comes into focus.

The camera holds the entire system in frame for all four impacts.
At P .56 look for the companion’s rings reflected in the mirror. A thin
seam of light opens between the two worlds. After seven frames of compression at 60 Hz,
hairlines spread from the contact along the edges of seeded Voronoi
cells. A shortest path tree sets the arrival at each junction and makes the
main branches wider. The pieces part along the same edges and keep the skin
of the world they came from. The main pair splits into 314 pieces on
wide screens and 160 on narrow ones, plus smaller splinters. A short
spray of incandescent grains follows the tangent to the collision
then curves back into the stream of fragments.

`mirrorTurn` in `scene/accretion-plan.js` picks one broad facet of that planet
whose path stays in view. Its reflection follows it through a full orbit.
The ring breaks from the impact side outward. Two ridges of gold dust shear
into long streams around that same facet and blend into the disk.
The separate click sequence still gathers the gas into
drops, freezes them and splits them into the original sectors.

The [accretion model](accretion.md) describes the optics and particle motion.
`glassEase` carries the last spiral into the first orbit in one movement.
The first impact comes at 9.93 seconds. The mirror makes contact at
10.60 seconds and its plates begin separating at 11.04. The other
pairs meet at 11.46 and 11.98 seconds. The broken faces circle the
shadow for 3.75 seconds between P .62 and .80. The camera starts
moving closer to the forming disk at 13.23 seconds.

The sky, solar surface, planet spins and free orbits use a common
clock that advances at a constant rate through the eclipse. The disk
turns at 3.32 radians per second from the first wakes through maturity.
Fragments retain their individual launch velocities and then settle
into orbit. The grains start braking
as the lanes form. The far side glows above the shadow.
The near side cuts across it,
revealing a darker underside. The light reaches the outer rim by P .84.
The ice and lane boundaries share the same projected rays as the lens releases. A crescent of grass
rolls across the shadow behind the last moving reflection. The point of
light curves out to meet the inside lane at P 1.005. From P 1.02 to 1.14 the disk stretches
into a stadium and the camera lifts to the measured oval.

The camera starts moving toward the Racing card at 18.09 seconds,
while the lens is still unwinding. Nine luminous borders each complete
one lap, picking out the glints of embedded grains. Their tips brake to rest at
the white start line while the last paint cools. `scene/track-plan.js` shares
that line, the tilt and the lane widths with the still SVG. The shader
projects the radial slope to keep the stripes sharp through the lift.
A narrow shadow stays in the rubber under the chalk. At night a cool light
grazes the near bend. The rubber, grass and chalk keep this light as they
rise into the easel.

The track keeps the size it had as it formed. It rests with about a sixth of
its length past the right edge, and one light keeps lapping (`trRunner`).
`trackLight` holds the navigation clear while the track passes beneath it.

### The mountains rise

The white mark pulls taut across the back straight. The bends uncurl into
wooden legs, the straights become supports and the infield turns over to
show linen. Follow the last stripe to the brass screw in the upper clamp.
The camera pushes in at P −.072. The first pigment lands at −.04 as the
last joint closes at −.021. By .115 the linen fills the view.

`scene/easel-plan.js` begins with the exact resting track projection.
`scene/paint-plan.js` and `scene/peaks-flight.js` share a view of the same
ground. A worker decodes local USGS elevation and water data. Two sweeps
of pigment spread into the valleys and forest. A high saddle between Lincoln
and Lafayette carries warm light from paint into granite and on to the
metal edges of the glass.

The low flight from P .42 to .76 spans about 3.43 screens on desktop and
2.19 on touch. It banks around Lafayette in snow, crosses the Pemi in the
thaw and looks toward Mount Washington in summer. A longer part of each
climb goes to changing the camera pitch. The final view looks straight
down. Gold contours rise, the Pemi Loop appears and the lines straighten
into the leading of the window.

From P .467 to .732 the low cloud bank rides below the summits.
`scene/glsl/peaks-weather.js` integrates four layers along the view ray,
stopping at the first terrain hit. Wind carries spindrift from measured
crests. A moving opening in the cloud field admits sunlight across
the valley. The same opening projects shadows onto the ground.

During the thaw at P .55–.662, look for an opening over the stream and
a green valley behind a snow-covered shoulder. The lower stands bud first,
while the lee side of the ridge holds its snow. The depth of the cloud bank,
scattered light and snow in `scene/glsl/peaks.js` follow the same season
clock. The flight and the underlying terrain stay fixed.

Watch the notch in the snowy shoulder at P .582–.59. A narrow strip of
sky reflects in the mapped stream at 29.41 km east, 35.12 km north in
the terrain grid. As the viewing angle steepens, the brightest reflection
moves downstream to a bend still hidden by the bank. The water stays in
the taller portrait frame a little longer. `tools/site/tests/peaks-flight.test.mjs`
checks both bends against the water data and traces sightlines through
the ridge at three viewport sizes.

At P 1 the view is overhead. Leave the trail, the 48 triangles and the
1,000-foot index contours in place as the glass comes up through them.
Low ground settles first. Sun rakes the exposed faces on the far ridges,
then catches the bronze. During the final dissolve the window slides
up to give the skyline room. The first light to stay lit is on Jackson.

Both the top view and the resting window sample the flight's elevation
texture. Its slope catches light through the coloured glass. The smaller
plate supplies the geometric leading and stands in for the relief when
the flight data isn't loaded. The glass goes translucent behind the type
and the hatched faces of the print. The skyline begins to rise during the
last half second of the hold, on the same scroll clock in both directions.

The skyline reads in climbing order from left to right. Its first ten
peaks belong to the Pemi Loop on July 24, 2021. The window shows the same
summits in geographic order. The selected peak lights its own cell, even
on a pane shared by several summits. Neighbouring peaks share a framing
where possible. Selecting a more distant peak slides its part of the
window into view. The glass returns to its original projection during the
walk out, before the camera tips toward the night sky. The skyline, date
and linked hike share one selection on the home page and in the log.

### Sidereal

The glass stays in view for the first .99 viewport heights. `siderealTime` in
`scene/afterimage-plan.js` then measures the shot in scroll distance from
P −.13. The player covers the whole passage in 16 seconds on desktop,
10 on touch. The fractional scroll distance drives the camera directly
during playback. A wheel step still settles through the scroll follower.

The landscape is in New Hampshire. The negative that develops in frame 01
shows the Atacama Desert in Chile. Both the star field and the developed
print use Alex’s `scene/data/atacama.jpg`. `scene/star-field.js` measures up
to 720 bright points. Look for a close double above two more stars, the
right one slightly higher. The following times are fractions of the shot
measured by `siderealTime`.

- **From glass to relief, 0–.098.** The last view of the window becomes
  the surface of the terrain. Light spreads from the selected ruby along
  the contours. The surface lifts as the camera descends to the west of
  Mount Lincoln. The first shadows follow the angle of the local skyline.
- **Last light, .098–.214.** Look north along Franconia Ridge. The sun
  slips behind a summit near .155. Its eighteen rays come from the nine
  edges of the iris. The flare follows the amount of sun visible over
  the actual ridge. We look through the low clouds only as far as the
  rock, so the near shoulder stays in focus while the valleys fill.
  The eye is still moving north when the first stars come into view.
- **Wind off the crest, .162–.284.** Turn with the divide just after
  sunset. The snow catches the last warm light from the near slope to
  the summit. Grains lift from the measured surface. The ridge hides
  the ones still on its far side. The closest crystals soften and
  stretch along the wind as they pass the eye.
- **Snow to starlight, .179–.325.** A band of light travels up the
  diagonal of the Milky Way. Three layers of dust move across it at
  different speeds. A darker fold cuts through the bright centre.
  One grain in each group comes to rest on a star measured in the
  photograph. The remaining snow leaves the frame before focus locks.
- **Into the shutter, .291–.364.** The brightest guide catches the
  eighteen rays of the setting sun, now blue-white. Only the blades
  turn. `scene/glsl/sidereal.js` projects the measured centres into
  the sky and maps the sky back to the same image. All four guides
  still fit through the opening at .355.
- **Silver exposure, .364–.594.** All nine blades meet at .364 and open
  at .371. The camera passes through the aperture to the same four points
  in silver. Before the edges become legible, a narrow reflection travels
  across the Milky Way. `throughGate` in `scene/glsl/reel.js` bends the
  stars, grain and perforations together over a cylinder with tangent
  flats. The same vertices reach the transport path by .594. Colour
  develops in local coordinates, starting with the denser silver grains.
- **Film to paper, .594–.941.** Colour spreads through the held exposure.
  A reflection travels from the camera shoulder along the perforations,
  across the bend in portrait and onto frame 01. At .611 the film
  advances again, curling into its full length by .778.
  The twelve prints lift free in a single wave from .783 to .941.

`tools/site/reel_check.mjs` also decodes the Atacama photograph and checks
that the four guides match distinct peaks. It tests their registration and
clearance inside the closing aperture in portrait, desktop and wide layouts.
It also resizes the opening on the live homepage, passes through the
lens and reverses to check that the glass still lines up with the map.

`scene/afterimage.js` and `scene/sidereal-motion.js` control the shot.
`mountain-print.js` shares the gallery layout with the outgoing ink scene.
`PRINT_FEED` sets the order of the negatives, their edge codes and their
landing places. Fuji and the deer stay next to one another at the centre
of the first row. Their shared pool of light continues onto the first
frame of Chess. The prints settle into two rows, three in portrait.
The earlier **Circles
of confusion** effect in `scene/glsl/lens.js` remains available as a fallback.

The earlier sky plates used [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851/)
by Ernie Wright, NASA/Goddard Space Flight Center Scientific Visualization
Studio, with Gaia DR2 data from ESA/Gaia/DPAC. Sidereal uses the Atacama
photograph throughout.

### Ink finding order

The Photography to Chess chapter starts on the visible gallery and ends on the
live game. Its camera, sources of pigment and 96 moving objects all take the
same scroll position as input. The player covers nine screen heights in 15
seconds at 0.6 screen heights per second. `ORDER_SECONDS` in
`static/site/lerp.js` sets that duration. `ORDER_SCENE` keeps the camera,
the 96 objects, the lettering and the landing on a 17.4-second clock.
Playback runs at 1.16×. The table and `seam_shots.mjs --seconds` use
elapsed playback time.

The twelve prints melt down their columns in two rows on desktop and
three on portrait screens. The original colours travel over the edges
in continuous folds. The pigment meets its reflection on a moving
waterline. `entryRadius` gives both halves of each central current the
same width. Only the visible waterline stops at the top of the screen.
The stems follow `surfaceLevel` out of view while the submerged caps
gradually shed its motion. Underwater, six translucent layers sample 32 earlier widths.
The middle sinks from rest. The flanks lift, curl back into the cap
and spread into thinner sheets. The two caps feed the dark e5 square
and the ivory e2 pawn. A plume already has weight before it suggests
the shape of a piece.

Each of the 126 original clouds supplies a nearby piece or square of the
same colour. The nine close views draw from two directions. Keep
`pose().g` for the pull and the turn. In `condensation.js`, `formation`
continues past that pull to set the last of the pigment. The eight
foreground pieces have their own finish times, bounded by landing.

Four dark foreground currents cross the nearer banks. Behind them, seven
pieces begin several times life size. They belong to the starting ranks.
The beams in `light.js` sample a moving field in world space so a band of
light crosses both the pigment and the carving beneath it. The merlons of
a rook rise independently, a turning knight draws out its mane and the
bishop's spiral separates at the mitre.

At close range three folds pass through the carving. Their motion
contracts towards the axis of a turned piece or through the cheek of
a knight to leave the water under the jaw clear. Longer sheets trail
the foot and mane. A distant piece uses one two-sided fold. The
squares use 2,400 droplets at close range and 280 farther away.

Three currents deliver pigment to each point on the carving. Their
sum increases with forward travel. Both the folds and the solid
surface use the same local weights. Intersections set first and the
last translucent pockets fill between them. `ocean.js` writes depth
only for sealed patches, then interleaves the front and rear folds
with the surrounding banks. All of this is evaluated at the requested
scroll position. A jump or reversal needs no saved fluid state.

`suspended` estimates the remaining pigment from the size and formation
progress of all 96 bodies. This controls the size and density of the
background clouds independently of the camera. The low shoals have their
own clock, so the last wave has material to lift after the high banks have
emptied. The flow is a deterministic visual approximation.

| Chapter time | What to look for |
| --- | --- |
| 0–1.83 s | Colour slips down all twelve photographs. Carbon reaches the water at 1.05 s and ivory at 1.22 s. |
| 1.83–2.68 s | The incoming streams spread into heavy, irregular plumes. Thin folds peel back from the tips. |
| 2.68–4.08 s | Carbon settles into the corners of e5. Ivory gathers into the e2 pawn. |
| 4.08–5.16 s | The head of the g1 knight emerges with a loose, streaming mane. The h8 rook is still a cloud. |
| 5.16–6.05 s | The eye crests the h8 rook and slips between the edges of the e1 and f1 squares. |
| 6.05–7.88 s | The descent picks out the f1 bishop, d8 queen and c7 pawn in turn. |
| 7.88–9.44 s | The c8 bishop leads the turn. The cross of the e1 king emerges above its liquid collar. |
| 9.44–11.25 s | The b8 and b1 knights close in from opposite sides. The camera rises between their heads, revealing the suspended grid. |
| 11.25–12.61 s | The light diagonals race from a8. The dark diagonals answer from the two neighbours of h1, half a beat later. |
| 12.62–13.47 s | Pawns and back ranks descend in overlapping rows. The frame drops with the armies aboard. |
| 13.47–15 s | The rails hit the bed. Fans of silt erupt at the corners and the pressure wave gathers the remaining ink into four dunes behind the live game. |

In `passage.js`, `route` describes the path in board squares. The climb and
descent each span nearly four squares vertically. At startup `dolly` measures
each arc in 24 steps. A second cubic spline controls distance travelled over
time. Move a row marked `guide` to reshape the bend without adding a speed
cue. The independent `gaze` curve lets the viewer see into each turn a little
early. Both position and aim have continuous velocity and acceleration
through the bends. The portrait camera eases back along the viewing direction
to hold both silhouettes in frame.

Eight lifted squares in `shoal` and the featured e5 square share their
destinations with the lower tiles. The paths in `sentries` bring both
knights past the lens before the common pull towards the board. Use
`clearance` for pieces and `underpass` for squares that need room on the
way back. Each offset reaches zero before its diagonal or rank lands.

Keep the formations in world space. Only the two late entrances start relative
to the upper edge of the lens, at distinct depths. Each advances from rest.
The folds follow the tip and the columns detach from the framing as the
camera turns right. Keep them until both ends have passed behind the eye.
Reversing the scroll retraces the entire path.

Over the rook, `currents.js` carries the ivory fold (seed 3.32) and the
higher carbon bank (3.1) along independent paths at different depths.
The curl behind them (5.3) has its own tilted axis in world space.
`light.js` bends its surface and turns the inner wash faster than the
rim. The descent brings the eye around its lip. At 6.60 and 7.95 seconds
`tools/site/tests/order.test.mjs` checks that the same curl stays in
frame on both layouts and that its depth drops by more than 40%.

The scene lives in `static/site/scene/order/`. These are the places to change
the shot.

- `mount.js` prepares the scene as the gallery approaches, maintains the two
  canvas layers and returns control to the band at either end. The still
  gallery and live board remain usable when motion is off or rendering fails.
- `prints.js` packs all twelve gallery crops into a texture, bends each
  image along its flow and reflects the result at the shared waterline.
- `passage.js` determines the camera path, when and where each piece and tile
  forms, and how it travels to its final square. Its last view uses the live
  board rectangle supplied by `home.js`.
- `currents.js` supplies the plumes and threads. `light.js` shades the water,
  ink and sand. `matter.js` shapes the incoming material on the surfaces of
  the tiles and the pieces built by `sculpt.js`. `ocean.js` draws the scene
  with instanced WebGL2 geometry.
- At impact, measure the front from the nearest point on the frame. The
  corners send out quarter circles. Each low plume takes its cue from
  `waveArrival` at its original position, so its own outward drift cannot
  delay its capture. The moving sand, contracting plumes and live artwork
  share the crest profiles in `../glsl/ink.js`. The board still occludes
  the mist as it rolls onto the page.
- `wash.webp` stores the plume textures. The commands in `tools/site/wash.cpp`
  regenerate it. Rebuild the pages after a change so the import maps include
  the current versions of the atlas and shaders.

`node tools/site/order_check.mjs` runs the actual page in Chrome. With a
local server running, use `node tools/site/seam_shots.mjs --seam ink
--seconds 0.62,1.05,1.83,2.35,2.68,3.5,4.08,4.78,5.56,6.32,6.85,7.42,8.77,9.43,9.95,10.35,11.5,12.3,12.9,13.47,13.8,14.4,15 --size 1440x900@2`
to inspect the landmarks. Repeat at `390x844@3` for touch framing. The unit
tests in `tools/site/tests/order*.test.mjs` also check the camera, the supply
of ink to each object, the silhouettes, reverse travel and alignment with
the live board.

On the first visit, `previews.js` waits for the board to land and plays
through 3. d4 once. **Play the reply** continues with 3…exd4 4. Nxd4.
**Replay** repeats the opening through d4. Back restores the saved move.
The article-card entrance uses the board texture and piece mask in
`scene/glsl/plume.js`.

## Checking the chapters

Compare the last animated frame with the first usable one at both sizes.
Scrub back through the same points and check the still page with motion
paused. `tools/site/seam_shots.mjs` captures specific moments and
`tools/site/seam_perf.mjs` measures the current build.

Run `node tools/site/lighting_check.mjs` to sample the header on desktop
and portrait, switch the lights mid-shot and check the return to the same
scroll position. Run `node tools/site/seam_perf.mjs --seam all --theme light
--passes 4 --size 1440x900 --dpr 2 --json /tmp/light.json` against a site
served on port 8100. Repeat for dark and for 390×844 at DPR 3. Keep recording
off during timing runs. Compare the first pass separately from the next three.

For the six lighting changes, local hardware Chrome on an M1 Max recorded
66,558 frame intervals across the four combinations of viewport and theme.
The highest 90th percentile in any of the seven stretches per transition
was 16.8 ms. The first approach to Chess still cost one 100 ms frame during
Photography on each cold run. The longest interval on repeat passes was
33.4 ms. Phone measurements used browser emulation.

During the Outdoors flight, use the large-screen terrain budget of 1.85
megapixels for extra sampling on high-density displays. At 1440×900 this
keeps the moving picture above native size. Keep the full terrain, weather
and forest detail, and restore the usual canvas size at the landing.

For historical comparison, the earlier full-page run on an M1 Max in
headless Chrome at 1440×900 and DPR 2 recorded 4,048 frames with none
over 20 ms. That measurement predates the current layouts and timing.
