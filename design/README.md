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
| About Me | A brass bead banks left across an emerald grid. The crest catches it and lifts it into sunrise. | A mint edge travels across the dark blue sheet and turns gold over the Charles. | Follow the edge from the bead’s first turn to the reflection beneath the red train. |
| Science | Amber water deepens to indigo. A pocket of cobalt keeps the copper beam visible against the returning blue sky. | The warm train windows reflect in dark water. Gold and turquoise catch successive folds in the wind. | The reflection curls into the poles. The last sweep leaves the live pulse in phase. |
| Racing | A blue-white shock darkens the daylight sky. The sun contracts to a pinpoint in a platinum mirror. | The first shell lights the dust from within. The eclipsed rings break into two gold streams. | Follow the last hot glint over the infield, into the first lane and across the white start line. |
| Outdoors | A window reflects off wet paint and snow. Warm light slips through the saddle during the thaw. | A smaller lamp gives way to blue hour, with the last warm light on the exposed ridge. | The mapped water catches the sky between ridges. Keep the selected pane as the relief settles. |
| Photography | Gold contour lines become sunlit snow over pale mist. Copper crosses the lens and the emulsion catches the coral light. | Bronze gives way to a rose horizon and cobalt snow. A cool reflection travels along the perforations of the camera leader. | The summit eclipses the sun. The first star catches the same rays before four stars pass through the pupil. Fuji and the deer land together. |
| Chess | The prints melt into the water. A hook of ivory draws the first plume into the pawn. | Silver catches the tight bends in the carbon ink as patches of polished wood emerge. | The gallery stays behind the moving waterline. The sand loses its last overhead reflection at the strike, then rises into four dunes. |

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
screens. The player scrolls at constant speed. Wheel smoothing starts
before the window lifts, so the print, aperture and camera move together.

The yellow dot follows the 33 points printed on the cover. The brass
ball takes shape as the last few lines give under its weight. In
`scene/glsl/critical-angle.js` the orthographic view opens into
perspective. The camera rises to show the full depth of the bank.
The ball sweeps toward the viewer, rounds the left wall and climbs
the far shoulder. The camera lowers once, then holds its angle for
the leap. On narrow screens it leads the turn and lets the ball
overtake it.

The ball sets a ridge in motion as it bears down on the left wall.
A mint highlight follows the ridge up the bank. The far corner
relaxes to leave clear sky behind the ball. At 6.85 seconds the ball
leaves the surface. The highlight slips away, then reappears beneath
it. At 7.95 seconds the returning ridge is descending with the ball.
The shadow closes, the surface gives and the engraved rows catch
the light in succession.

`scene/fold-plan.js` keeps the ball, sheet and camera on one reversible
clock. A cubic spline lays out the path on the flat grid. As the well
opens, the sheet bends along straight lines that converge outside its
edges. A moving change in curvature shapes the ridge while preserving
distances along the sheet. The converging lines become parallel as
the last arch rises.

Each frame stores 49 positions and tangents spaced by distance along
the profile. In `scene/glsl/fold.js`, cubic interpolation of this
profile gives the grid, contact shadow and ball one shared surface.
The highlight follows the same curve as the ridge. Four narrow strips
give the unbroken sheet thickness along its edges.

Six previous contacts give the gold trail its curve. The trail breaks
at liftoff and resumes on landing. The inlay turns with the distance
rolled and coasts over the gap. Tangent distances in
`scene/roll-steps.js` restore the same spin on a reverse seek.
After changing the path or bend, regenerate those distances with
`node tools/site/reel_check.mjs --write-roll` against the local site,
then regenerate the WebGPU shaders and rebuild the pages.

After the catch, the ball rolls through the foreground. The ridge
broadens into a single arch and the mint edge warms to gold. At
12.9 seconds on the sheet’s clock, about 13.1 seconds into playback,
the ball carries the upward speed of the arch into the sunrise. The
crest falls away as the brass turns white hot. One glint runs down
the last illuminated rule, breaks across the ripples of the Charles
and travels up a bridge arch to meet the train’s headlamp.

`scene/opening.js` and `scene/opening-gpu.js` carry one depth-tested
mesh through the sequence. WebKit starts compiling the shaders from the
homepage head and crops the expanding tile inside the render pass. If
a jump outruns the water shader, scrolling still moves the sheet. The
full range returns over 180 ms once the shader is ready. Reversing
pauses that adjustment.

The 649-column mesh has 144 strips. Creases at rows 48, 64 and 80 form
the shoreline, the near roofs and the foot of the far towers. The far
edge rises into Boston’s skyline using the rooflines from the About
illustration. Projecting the uprights along the sun’s rays into the
framebuffer’s alpha channel records which parts of the river lie in
shadow.

On desktop the city settles into its frame between 15.6 and 17.6 seconds.
Sunlight traces the text from left to right starting at 16.1 seconds,
or 16.7 seconds on stacked layouts to let the city clear the copy.
Both finish at 19.1 seconds, leaving the last 0.4 seconds interactive.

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

The player moves at **0.6 viewport heights per second** until the Chess
chapter, where it covers the measured distance in 17 seconds. These are nominal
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
| Ink finding order | Chess | 7.65 | 17 s | 7.65 | 17 s |

`scene/opening-plan.js` sets the opening distance. The five seams below it
use `holdFor`, `holdAt` and `easeFor` in `static/site/lerp.js`. A hold keeps
the scene at viewport size as the reader scrolls. Its lead-in takes .95
screens, or one screen for Chess. Science scrolls in over the last .75
screens and Outdoors over the last .06.

The four middle chapters use `cosmosEase`, `glassEase`, `folioEase` and
`darkroomEase`. Their eased progress maps to `P` from −.2 to 1.2 through
`transitP`. Chess uses `orderEase` on its own 17.4-second scene clock. Seeded paths let the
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
The wood keeps the curve of the original lane as it straightens. The
field has a thick edge with folded linen and tacks, visible as it rolls
past edge-on. The camera pushes in at P −.072. The first drop shadows the
cloth just before it lands at −.04. The last joint closes at −.021. By
.115 the linen fills the view.

`scene/easel-plan.js` begins with the exact resting track projection.
`scene/paint-plan.js` and `scene/peaks-flight.js` share a view of the same
ground. A worker decodes local USGS elevation and water data. Two sweeps
of pigment spread into the valleys and forest. Bristles part the wet
paint into ridges and leave fine tapered ends. As the relief rises,
the window glint becomes sidelight on the saddle between Lincoln and
Lafayette. The same saddle catches the last light on the bronze.

The low flight from P .42 to .76 spans about 3.43 screens on desktop and
2.19 on touch. It banks around Lafayette in snow, crosses the Pemi in the
thaw and looks toward Mount Washington in summer. A longer part of each
climb goes to changing the camera pitch. The final view looks straight
down. Gold contours rise, the Pemi Loop appears and the lines straighten
into the leading of the window.

The flight has a separate WebGL program in `scene/glsl/index.js`.
The terrain worker builds a single 3D texture of water content and
transmitted light in `scene/cloud-bank.js`. The three light channels
record how much reaches a point from above and from either side.

From P .467 to .732 a low cloud bank rides below the summits.
`scene/glsl/peaks-weather.js` integrates the volume up to the first
ridge, including the last partial step. A break in the clouds admits
sunlight across the valley and casts the corresponding shadow on the
ground. Wind carries spindrift off the measured crests. A maple leaf,
three depths of falling snow and the first windblown petals follow the
same scroll clock in `scene/glsl/peaks-wind.js`.

During the thaw at P .55–.662, look for an opening over the stream and
a green valley behind a snow-covered shoulder. The lower stands bud first,
while the lee side of the ridge holds its snow. Patches of sunlight
move across the flowering trees and the bright tips of the spruce.
In summer the flight sees the cloud volume from the side as two banks
of cumulus beyond Washington. Two hawks beat their wings at different
rates, bank and glide in front of the clouds.

Watch the notch in the snowy shoulder at P .582–.59. The opening in
the clouds catches the crests of the ripples at 29.41 km east, 35.12 km
north in the terrain grid. A streak of gold slips between two strips
of reflected blue. As the viewing angle steepens, the brightest light
moves downstream to a bend still hidden by the bank. In portrait the
clouds part farther around the ridge and the water stays in view a
little longer. `tools/site/tests/peaks-flight.test.mjs` checks both
bends against the water data and traces sightlines through the ridge
at three viewport sizes.

As the view levels out overhead, `scene/glsl/peaks-map.js` engraves
200-foot contours with a heavier line every 1,000 feet. On narrow
screens the final ascent brings the west side of the Pemi Loop inside
the frame. A point of light traces the trail, including the return leg
of each spur. It lights the first ten summit triangles according to
distance travelled. The other 38 emerge across the surrounding ranges.

At P 1 the glass begins to come through the map. Low ground settles
first. A single displacement bends all the lines at a joint so they
stay connected as the leading straightens. The triangles fold down
in climbing order into the red panes of the resting window, each at
its own geographic address. The window slides up to give the skyline
room. The last glint comes to rest on the selected summit, initially
Jackson.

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

The gallery, camera, pigment and 96 moving objects all use one scroll
position. The player takes 17 seconds to traverse the same 7.65 screen
heights a visitor can scrub by hand. In `static/site/lerp.js`,
`orderEase(raw) * ORDER_SCENE.duration` gives scene seconds, from 0 to 17.4.
Use `orderElapsed(t)` for the elapsed player seconds at scene time `t`.
Use `orderTime(seconds)` for the inverse. Keep scene
coordinates out of elapsed-time tools such as `seam_shots.mjs --seconds`.

On a cold entry the player holds the last gallery frame until the ink
and the prints are ready or the still board takes over. A direct jump
and the approach from Photography share this wait. A scroll gesture,
pause or another chapter choice always returns control to the visitor.
If a request stalls for 30 seconds of visible playback at the gallery,
the player releases the spacer and continues into the live Chess section.
A late image cannot restart the discarded shot.

| Player time | What to look for |
| --- | --- |
| 0–1.36 s | The twelve prints soften into streams. Colour from each upper print runs into the print below. |
| 1.36–2.51 s | Carbon strikes the water first, then ivory at 1.61 s. The lens crosses the two expanding rings. |
| 2.51–5.14 s | Carbon feeds the e5 square. The white e2 pawn starts drawing from the water at 2.90 s. |
| 5.14–6.85 s | The h8 rook closes around the dark current as the g1 knight draws a bright stream over its shoulder. |
| 6.85–8.35 s | Follow the black plume to the c7 pawn and look past it for the white stream curling into the bishop. |
| 8.35–10.62 s | The f1 bishop opens a diagonal cleft. The d8 queen forms across the channel as the water clears around the bishop. |
| 10.62–12 s | The camera eases to a stop. The d8 queen holds the foreground while the knights and the e1 king gather ink. |
| 12–13.62 s | The first squares appear behind the queen. Pieces fly in from the edges as the board descends. The first square seats at 12.42 s. |
| 13.62–16.2 s | The f2 pawn lands as the last diagonal closes. The staggered arrivals continue through the black king at 16.03 s. |
| 16.2–17 s | The board strikes the sand. The wave clears the last ink and reveals the live game. |

The scene lives in `static/site/scene/order/`. Start at the visible change
you want to make.

**The inlet.** `mount.js` prepares two canvases and uploads one print per
frame while the original gallery is still visible. `printEdges` in
`mountain-print.js` registers the four edges before the paper tilts.
The incoming film, the gallery links and the outgoing ink use those
edges. Match the moving paper's penumbra to the gallery's box shadow.
The photo layer has no depth attachment. It can use up to 5.2 million
pixels on desktop and 3.1 million on a phone. The multisampled water
has its own limit of 1.32 million or 1 million pixels respectively.

`prints.js` and `optics.js` use the same displacement on both sides of
the waterline. Each drop stretches from a print and lifts a curved sheet
of water on contact. Near and far faces of the sheet surround the stream.
The reflection breaks where the drop enters. The inlet width comes from
`entryRadius` on both sides of the join. Two later columns enter at the
upper edge of the lens. `currents.js` integrates the discharge at each
mouth, then samples 32 earlier sections. The tip carries its entry speed
below the surface as the rest of the column begins to sink. In `matter.js`
six sheets turn back into each cap. In `smoke.js` the edges curl around
a ring. The last parcel can still be travelling after the mouth closes.

**The water.** In `pigment.js` a bank owns a fixed amount of one colour.
There are 217 banks including 80 independent currents. For both colours
`SUPPLY` quadruples the mass of each of the seventeen shares. Pieces and
tiles draw four shares (16 original units) and thirteen shares (52 units)
remain in circulation. Moving a bank or changing a branch must preserve
this accounting. Give each branch a disjoint fraction of its parent's
mass. A shared source can feed more than one destination. Depletion follows
departures in world space. `illumination.js` estimates the overhead light
at three depths, so withdrawing a bank can illuminate what lies below.

The camera moves through one continuous volume. The nine formations alternate
ivory and carbon. `pulls` in `passage.js` assigns each featured piece its
own local supply. The first pass includes the e5 tile. All 133 local
sources empty completely, even while the next plume is already visible.
The other 84 sources feed the outer ranks and remaining tiles and carry
the reserve toward the bed. The reserve is measured across each colour.
No part of it is added to a passing plume.

Seven of the independent currents reach back around the turns. In
`pigment.js` their size is a pair in board squares. The radius sets
the width of the roll and the reach sets the distance along its axis
from the centre to either end. Three belong to the bishop and pawn.
Four feed the two knights and king. In `smoke.js`, both the loose
surface and its departing sheets use the same stretch and twist.
`illumination.js` distributes the shadow along that axis. Keep the
extended ends in view when adjusting culling or detail in `ocean.js`.

A cloud can drift before its first departure. Read the shot marks in
`tools/site/order-world.mjs` in scene time. The approach mark fixes a
camera for measuring local depletion. At the pass mark the last strand
has entered the piece, the silhouette still fits inside the frame and
the next pull is already under way. The two knights have extra space in
the frame while the king fills. The point of least physical distance
can come after the subject has left the screen. Check the visible intake
and closest approach separately in `order_optics.mjs`.

**Timing a pull.** Each entry of `intakeCues` in `pigment.js` gives the
first departure and last arrival in scene seconds. The schedule uses
`formationElapsed` and `formationTime` to fit the piece's local ink clock
to both ends independently of playback. All branches of a pulse share its rate. The same clock
keeps running after intake so the inner turns can finish before the
surface sets. Other pieces and squares count back from their setting
times. Use `flowAt(receiver, t)` for the local time at scene time `t` and
`sceneAt(receiver, local)` for the inverse. Both work in reverse.

`filaments.js` concentrates the dye along overlapping turns and normalises
each cross section. In `smoke.js` the optical footprint contracts with the
plume as it leaves its bank, then widens at the inlet. The per-fragment
limit scales with the supply to retain dense crests. Only the subdivision
estimates in `prepare.js` and `ocean.js` use the original sheet sizes.

**Inside a piece.** `forms.js` and `knight.js` describe the paths in local
coordinates. In `circulation.js`, a pulse can share edges with another
branch, split and make a return journey. Speed depends on path length,
width and turning. Each type of piece has closed paths that return through
the body. In the knight, pulse 21 splits toward the jaw and mane. Pulse 42
rises from the base and returns by two routes. `anatomy.js` samples moving
frames on these paths.
`smoke.js` carries the labels on folded sheets from the free roll through
its accelerating tail and into the internal network. The transport clock
can run backwards or jump directly to any frame. This is a prescribed
three-dimensional flow with analytic deformation. It does not solve fluid
pressure on a grid each frame.

**Compression and the surface.** `volume.js` builds distance fields from
the actual carvings in `sculpt.js`. `deposition.js` bins arrivals in 72
time intervals and stores local milestones in a 12 × 18 × 12 field per
body. A tile uses four vertical layers. The field governs compression
and the earliest coherent surface. `ocean.js` draws the circulating folds
and submits only the solid carving pass. In `matter.js`, wet patches
start recessed inside the folds. Their reflections settle as their normals
relax. The last arrival and the last patch can be seconds apart. A window
of reflected light crosses each tile when it seats. The remaining folds
bend the reflection. Its intensity depends on how much light the material
already returns in each channel, so texture survives on the ivory squares.

**The lens.** `passage.js` measures each arc of `route` in 24 steps.
A second spline maps time to arc length. Move a row marked `guide` to
reshape a bend without adding a speed cue. `gaze` controls heading, pitch,
roll and field of view. `inkPace` in `lerp.js` eases through each turn
in one sweep. Check the centre ray on the player clock, including the
shift of the lens on phones. Portrait uses a setback and an off-axis `pan`
to frame the pawn, rook, crown and two profiles. The lens opens earlier
on tablets. In a very tall window it preserves the horizontal angle
during collection. At the queen, `cameraTime` eases the eye, orientation,
field of view and portrait crop to rest together. Keep the later `route`
and `gaze` knots because they determine the earlier spline tangents.

The water stays in this view. `bedView` places the sand at the back of
the shot using the live board rectangle from `home.js`. By 12 player seconds
`boardView` has placed the squares in that distant frame. `fromChannel`
holds the loose ink on the same sightlines. The water stays still as the
board drifts down and grows into its final rectangle.

**Assembly.** In `passage.js`, `foreground` and `lanes` place the returning
pieces in the held view. Each piece follows its own curve into depth.
`arrivals` sets the order and the bend of each flight. `gather` varies
the bank and crest with the seed. The intake guides keep their original
timing in `inkLand` and `driftEnd`. The outer supplies catch up after the
queen so each piece is solid by its new landing time. Leave room above the
black king for the header and on the right for the last rook in a narrow window.
`wake.js` samples five positions of the same piece relative to the
falling board. A direct seek reproduces the wake without a frame history.
`shallows.js` projects rays through a rippled surface onto a repeating
texture. Their density lights the sand, carved pieces and moving wakes.
Each contact sends a short reflection across the surrounding lacquer.

**Impact.** Measure the front from the nearest point on the frame. The
corners send out quarter circles. Each low plume takes its cue from
`waveArrival` at its original position, so its own drift cannot delay
capture. The sand, contracting plumes and live artwork share the crest
profiles in `../glsl/ink.js`. In `light.js`, smaller ripples lead the front
and fine grains follow the outward motion at the corners. The board occludes the mist as it rolls
onto the page. The gallery and live game remain usable with motion off
or after a rendering failure.

**Preparation.** While Photography is on screen, `fields-worker.js` runs
`compilePassage` from `prepare.js` alongside shader compilation and photo uploads. The worker
hands the page the meshes, sampled paths, volumes, deposition, light
openings and filament textures in one message, then exits. The worker
has its own module map. Keep `ORDER_DEPENDENCIES` in `../worker-cache.js`
in sync with the imports of `prepare.js`. The worker cache test checks
that list. A worker reports completed stages as it builds. If it fails
or makes no progress for 4.2 seconds, `fields.js` steps through the same
generator on the page. Only the page owns the GL resources.

`tools/site/wash.cpp` regenerates the wash texture. After changing any
module or texture, run `python3 tools/site/build_pages.py` to refresh
the import maps. Check the actual page with `node tools/site/order_check.mjs`.
The [study and measurement tools](../tools/site/README.md#inspecting-ink-collection)
can isolate an inlet, fix a lens, trace a branch or compare fluid and
carving coverage. For a served page, try
`node tools/site/seam_shots.mjs --seam ink --seconds 0.5,0.89,1.36,1.53,1.77,2.51,2.8,3.61,5.14,5.99,6.85,8.35,9.68,10.62,11.65,12,12.25,12.62,13.18,13.7,14.5,15.41,16.03,16.2,16.45,16.8,17 --size 1440x900@2`
and repeat at `390x844@3`.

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

Before the new Chess flight, the six lighting changes in Chrome on an M1 Max recorded
66,558 frame intervals across the four combinations of viewport and theme.
The highest 90th percentile in any of the seven stretches per transition
was 16.8 ms. The first approach to Chess cost one 100 ms frame during
Photography on each cold run. The longest interval on repeat passes was
33.4 ms. Phone measurements used browser emulation.

For Photography → Chess, `node tools/site/order_check.mjs --player-only`
times the automatic player from the first visible movement through the
live board handoff. Repeat with `--theme dark`. On an M1 Max in Chrome 159,
three runs per layout and theme gave 60.00 fps on external power, with a
maximum interval of 16.8 ms across 14,340 samples. On battery in Low Power
Mode, desktop medians were 59.95 fps in light mode and 58.90 in dark mode.
The heaviest frames came as the camera passed the two knights. The portrait
layout ran at 60.00 fps in both themes on the same Mac. The viewports were
1440 × 900 at DPR 2 and 390 × 844 at DPR 3.

During the Outdoors flight, use the large-screen terrain budget of 1.85
megapixels for extra sampling on high-density displays. At 1440×900 this
keeps the moving picture above native size. Keep the full terrain, weather
and forest detail, and restore the usual canvas size at the landing.

For historical comparison, the earlier full-page run on an M1 Max in
headless Chrome at 1440×900 and DPR 2 recorded 4,048 frames with none
over 20 ms. That measurement predates the current layouts and timing.
