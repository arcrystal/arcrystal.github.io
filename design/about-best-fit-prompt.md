# Best Fit: build prompt for the cover, the About Me transition and the About Me section

Status: plan only. Nothing here is built. Paste everything below the line into a new session to build it.

---

Rebuild the homepage cover, the transition from it into About Me, and the About Me section of `arcrystal.github.io`. Read `design/README.md` first. Work on `main`. Do not commit or push until I ask.

## 1. The idea

**Geometry and luxury are the same object at two distances.**

From far away it is a diagram: flat color, hairlines, square handles, exact curves. Move closer and each hairline has thickness. Closer still, it is a strand of spun glass with light running through it, and the plotted surface is cloth. Nothing dissolves from one style into the other. The camera moves, and the drawing turns out to have been made of something.

One mathematical surface carries the whole transition. It is a loss landscape, the surface a neural network descends as it learns. That is Alex's work. As the transition runs, the same surface is read four ways:

1. as a **plot** in the About Me tile
2. as **cloth**, when the camera reaches it
3. as a **fingerprint**, when its level curves are seen from overhead
4. as **Boston**, when those curves relax into ripples, a rail and a skyline

The fingerprint is the hinge. About Me asks "Could you tell who wrote it?", about a model that looks for clues to an author. A machine descends a surface, and what it finds at the bottom is one particular person.

One small bright **bead** leads the eye through every shot. It is the sample on the plot, then the weight that dents the cloth, the core of the fingerprint, and finally the headlamp of the train.

If an effect does not help the bead get to the bottom, or the lines become a person, cut it.

## 2. Reference and palette

The reference is a row of three article tiles from a technology company's news page. Take its grammar. Do not reproduce its artwork, wordmark or layouts.

What makes it work:

- One sheet of graph paper runs under everything, at two densities, one four times finer than the other.
- Flat panes snap to that grid and overlap. White, cyan and lime panes sit beside one very dark field.
- The main plot sits in a hairline frame with small solid **square handles** at its corners, like a selected object in a drawing program.
- Precise line work: wireframe surfaces, nested squares turned a few degrees, sine traces, vector fields, dotted axes.
- One corner holds a **sculpted, marbled relief** with real light and shadow. Geometry already touches something lush there. This project grows that corner until it fills the screen.

Colors sampled from the image:

| Role | Hex | Use |
|---|---|---|
| Paper | `#FAFAFA` | Ground, plates |
| Field | `#005850` | The one dark pane, day ink |
| Line | `#007468` | Hairlines, handles |
| Mint | `#94D8CC` | Secondary lines, mesh on the dark field |
| Cyan | `#A0EBFA` | Flat wash |
| Lime | `#C0F498` | The highlighted curve, the bead's trail |

Build every shot from these roles. Keep lime to about 6% of any frame so it stays electric. Neon here means a pure color on a clean ground. Avoid bloom haze, scan lines, glitch effects, fake code and HUD text.

**How it becomes yellow.** About Me stays yellow in both themes. Lime is yellow's neighbor, so the journey runs teal → lime → lemon → butter in one direction, driven by one uniform. By the last frame the reference roles have become the section's existing tokens in `static/site/palette.css` (`#FFF3B8` day, `#241D09` night).

Put all colors in one new module, `static/site/scene/plot-palette.js`. CSS, shaders and generated SVG all read from it.

## 3. The cover

### Layout

The whole viewport is one sheet of graph paper. Every edge on the page lands on its grid, including the text plates.

- **Desktop:** the left third holds a white plate with the six color marks, "Alex Crystal", the existing sentence and the two existing buttons. The right two thirds hold six square tiles, three across and two down. At 1440 × 900 all six tiles and their titles fit without scrolling.
- **Phone:** the name plate comes first, then tiles two across and three down. The cover may be taller than the screen. `cover.js` already measures that as `excess`.
- Below each tile, as in the reference, set the section title and then the number and its existing one-line fact in small type. Reuse `REEL_NOTES` in `tools/site/build_pages.py`. Add no other copy.
- Corner radius 8 px on tiles, 0 on inner panes. No drop shadows.

### Six tiles, one grammar

Every tile has the same five parts in a different arrangement: a wide grid, a fine grid, a flat wash, one framed plot with handles on a dark field, and one corner of sculpted relief. Hue tells them apart first, then the plot.

| Tile | Wash | Neon | Line | Field | Framed plot | Relief corner |
|---|---|---|---|---|---|---|
| About Me | `#FFF3A6` | `#FFE23D` | `#A87900` | `#5C4300` | A saddle that falls into a basin, with a bead resting on the saddle point | Folded amber silk |
| Science | `#BFE3FF` | `#5CC8FF` | `#1767B8` | `#062F66` | Dipole field lines tilted off a spin axis, a pulse train beneath | Marbled nebula |
| Racing | `#FFD9AD` | `#FF9A3D` | `#C4500F` | `#6B2406` | Eight lanes drawn as offsets of one oval, sinking into a gravity well | Fractured ice, lit orange |
| Outdoors | `#CFF2C4` | `#9BEF7A` | `#23804A` | `#0C4429` | A wireframe of the Presidential Range, from the elevation data already in the repo | Stacked contour cuts |
| Photography | `#FFD0C9` | `#FF7A6B` | `#C23528` | `#661410` | Rays through a lens to a focus, aperture blades as rotated polygons | Developing emulsion |
| Chess | `#DED2FF` | `#B79CFF` | `#6F47C2` | `#321A6B` | A board in perspective with every square a knight can reach from f3 | Ink diffusing in water |

At night, the ground is a very dark teal, washes drop to dark tints and neon carries the lines. Keep the hues.

### Behavior

- At rest the cover is almost still. The bead breathes on its saddle point, which is an unstable balance. It looks ready to fall.
- Hover or focus: that tile's handles step outward by one fine grid cell, its plot animates for as long as it is held, and its relief corner grows by one module. The other tiles do nothing.
- Touch keeps today's rule: first tap previews, second tap opens.
- Each tile is a real link with a visible focus ring. The cover works without JavaScript or WebGL as static SVG written by `build_pages.py`.

## 4. The transition

`P` is phase, 0 to 1. Travel is **8.4 screens on desktop (14 s at the player's speed) and 6 on touch (10 s)**. Everything is a pure function of `P`, so scrubbing backward retraces it exactly.

### Beat 1. Selected, P 0–.05

The four handles on the About Me tile brighten. The name plate and captions slide off along grid lines, wiped by pane edges. Nothing fades. The bead tips off balance.

### Beat 2. Resized, P .05–.17

The About Me tile is resized like an object in a drawing program. Its handles travel to the four corners of the screen and the frame follows. The aspect ratio changes, but the plot inside keeps its proportions and simply shows more of itself.

The other five tiles are pulled along. Each gives up its one principal curve, which is drawn taut into a **single colored thread**: blue, orange, green, red, purple. The five threads enter the dark field and become five lines of the mesh. They stay traceable through every later beat. They are the rest of the site, already woven into this person.

As the frame passes the screen edge, the tile's gold ramp gives way to the reference teal, from the outside in.

### Beat 3. The descent, P .17–.34

The flat axonometric view tips into true perspective. What was a diagram now has a horizon. White mesh on deep teal, with lime level curves at even heights.

The bead rolls. It follows the real gradient-descent path from the saddle to the basin, slow to leave, quick on the slope. The camera drops in behind it, low, and banks with the path. A lime trail records the route. Small dotted normals rise from the surface as the bead passes, then lie back down.

Everything is still flat color and exact line. Hold that discipline here so the next beat can land.

### Beat 4. Closer, P .34–.54. The richest passage

The camera keeps descending toward the surface and the lines keep getting thicker, because they are getting closer.

- At about 3 px wide, a hairline shows a highlight along one side.
- At about 12 px it is a **strand of spun glass**, two plies twisted together, with lime light travelling inside it.
- Between the strands there is now visible weave. Warp crosses over weft, and the dark field between them is sheer, deep green silk with folds beyond it.

The coordinates never change. The same function that placed the hairline places the strand. Only the distance is different.

Then one fold of the surface rises over the camera, and we pass beneath it. Light comes through two layers of weave. Their grids cross at a few degrees and form broad moiré bands, the reference's turned squares made in cloth. The five colored threads pass overhead like lit filaments. A single raking light crosses once, from left to right, leaving cyan on the cool side of each strand and warm lime on the other.

Ahead, the bead presses a real dent into the cloth, and the strands around it draw tight.

This beat should feel like the silk in the current opening: heavy, translucent, slow. Use that material as the standard to beat.

### Beat 5. The person at the bottom, P .54–.70

The bead reaches the minimum and stops. The impact sends one ring outward, and each level curve it crosses lights up and stays lit.

The camera rises straight overhead. As it does, the warp and weft sink back and the level curves come forward as raised ridges. Concentric rings hold the center. Farther out they open into arches. A few ridges fork. A few simply end. The five colored threads are among them.

Around **P .66** the whole frame reads, all at once, as a **fingerprint** in glass and gold on deep teal, with the bead at its core. Hold it for about .8 s of slow drift. This is the picture people should remember.

It must be recognizable without a caption. Get the ridge width, forks, endings and pores right, and leave the edge of the print ragged where the pressure was lighter.

### Beat 6. The print opens, P .70–.86

The basin grows shallow. The rings at the core slip out through the one place the curves cross, and the ridges relax into long, nearly level lines. Nothing is cut or cross-faded. Each ridge can be followed.

- The lower ridges loosen into **ripples** on the Charles.
- The ridge through the core pulls straight and becomes the **rail**.
- The upper ridges stand up, one behind another, into the **Boston skyline**. Each line is a horizontal section through the city, hiding what lies behind it.

Color completes its move from lime to lemon to butter. By day the paper brightens from the horizon. At night the sky goes to deep gold and the lines carry the light.

### Beat 7. The bead becomes a lamp, P .86–1

The bead runs along the rail and lights it as it goes. The red train draws itself behind it, car by car, in the same line weight. The view pulls back. Handles appear at the corners of the picture and it is a pane again, a plot on a sheet of graph paper, now butter yellow. The title plate, text and caption slide in along the grid.

The piece ends in the idiom where it began. The reader now knows what the lines are made of.

## 5. The section at rest

Keep every word of the current copy, both links and their targets.

**Left:** chapter marks, "About Me", the two paragraphs, "More about me →".

**Right:** one large framed plot, *Boston in level lines*, with square handles, overlapping a flat lemon wash and a strip of fine grid. About sixty lines draw the river, bridge, train and skyline. The strand material survives in one place: the relief corner of the pane, where a few lines thicken into gold glass. On close inspection the fingerprint's forks remain in the water.

**One thing to use.** A small inset pane plots the train's speed against distance to the next stop. The reader drags the stop along the rail. The curve redraws and the train runs it.

This demonstrates the question in Alex's essay: when stops are close, how much time does a train spend at top speed? Two curves share the plot, a gentler start and a quicker one, both with the same top speed.

- Use equal rates for starting and stopping. With distance `d`, top speed `v` and rate `a`: if `d ≥ v²/a`, the trip takes `d/v + v/a`. Otherwise the train never reaches top speed and takes `2√(d/a)`.
- Start with `v = 18 m/s`, `a = 1.0` and `1.4 m/s²`. A 300 m trip takes 34.6 s against 29.5 s. At 1,600 m it takes 106.9 s against 101.7 s. The saving stays near 5 s, so it matters most on short hops.
- These are illustrative values. Do not attribute them to the MBTA or to any real train.
- The control is a native range input with a visible label. Proposed new copy, for my approval: "Distance to the next stop" and "Time at top speed".

**Leaving for Science.** The current seam already turns the river's reflections into the two funnels. Keep that working unchanged. The new drawing must keep a 1000 × 600 viewBox, the rail at y = 360, the water at y = 455 and the four cars at rest across x = 166–726. `riverLight` in `home.js`, `riverSky` in `glsl/transit.js` and `glsl/resonance.js` depend on those numbers.

## 6. One function

All the surfaces and lines come from one height function, in a new `scene/fit-plan.js`, with a GLSL twin tested against it:

```
H(x, y; P) = κ·saddle(x, y) − A·g(x, y) + τ·y        g = exp(−(1.25x² + y²) / 2s²)
```

| Reading | κ | A | τ |
|---|---|---|---|
| Plot, descent, cloth | 1 | high | 0 |
| Fingerprint | → 0 | high | rises to 1 |
| Boston | 0 | → 0 | 1 |

**Why the print can open without a cut.** With κ = 0 and τ = 1, the basin has one minimum and one saddle while `A > A* = s·√e`. As `A` falls through `A*` the two meet and cancel. Below it, no closed rings remain and every level curve is a single-valued line across the frame. I checked this numerically at s = .34, where A* = .5606.

**Ridges.** Draw the print as `cos φ`, with `φ = 2πH/λ + Σ ±atan2(y − yᵢ, x − xᵢ)`. Each `atan2` term makes one fork or ridge ending. Place about 24 on desktop and 14 on phone, in opposite-signed pairs, from a fixed seed. Bring each pair together and cancel it before `A` reaches `.8A*`.

**From pixels to lines.** Above `.8A*`, a fragment shader draws the ridges. Below it, instanced ribbons take over. Each solves `H(x, y) = c` for `y` with a few safeguarded Newton steps, which is safe because `H` is monotonic in `y` there. Both draw the same curves during a short overlap, so the exchange should be invisible. Then add each line's skyline or ripple offset.

**The bead.** Integrate gradient descent once at load, resample it by arc length and store it. The path must start at the saddle and end at the minimum.

**The city.** Add `tools/site/boston_lines.mjs` to derive line profiles from the existing `about/page/transit.svg`. Write `about/page/boston-lines.svg` for the still page and a compact array for the shader, from one source.

**The cloth.** Strands are camera-facing ribbons whose width is a fixed size in world units with a floor of one device pixel. That one rule produces the whole hairline-to-glass change. Shade them with an anisotropic highlight, a two-ply twist in the normal and transmitted light. Fade fine detail by its projected size to prevent shimmer. The only moiré should be the one in Beat 4.

## 7. Where it goes

| Area | Change |
|---|---|
| `tools/site/build_pages.py` | `home_page` cover markup, static SVG tiles, `band_about` |
| `static/site/cover.js` | Tile measurement, plate exits and the section handoff. Keep `cover.sketch`. |
| `static/site/scene/opening-plan.js` | New pose, camera and travel. The current phase curve includes a slowdown for the pen's underline. Remove it. |
| `static/site/scene/opening.js` | New passes behind the existing `ready`, `unavailable`, `prepare`, `warm`, `draw`, `dispose` and `sweep` interface |
| New: `scene/fit-plan.js`, `scene/plot-palette.js`, `scene/glsl/fit-*.js` | Function, colors, shaders |
| `static/site/home.js` | Replace `sectorAt` and the dial geometry with tile hit-testing. Keep preview and touch behavior. |
| `static/site/expand.js`, `turn-page.js` | A tile click grows from that tile's rectangle, not from the whole `[data-crystal]` |
| `science/page/algorithms.json`, `design/README.md` | Describe the new algorithms and beats |

Keep `.ph[data-world]`, `.ab-sketch`, `.ab-plate`, `.ab-cars` and `.ab-caption` as hooks. The router, the river and several checks use them.

The reel, silk, pen and "hello" leave the homepage. **Leave their files in the repo.** `reel_check.mjs` imports the silk shaders and the social card reads the reel from the cover markup, so give both a deliberate replacement. The article at `/about/` keeps its current bridge drawing in this pass unless the page turn looks wrong beside the new one.

## 8. Rules

- Live code only: WebGL2, SVG, CSS. No rendered media, new libraries or downloads.
- Section colors are fixed: yellow, blue, orange, green, red, purple.
- I have rejected mosaics and hard rectangles in earlier transitions. Here rectangles are allowed as panes and frames, because the reference is built from them. The picture must never shatter into tiles.
- One story, one bead, one light sweep. No particles for their own sake.
- With Motion paused or reduced motion on, the cover and section are complete stills, with no added scroll. The speed inset still responds, without animating the train.
- Do not change the other five transitions or the click entrances from article cards.

## 9. Build in this order, and stop at each gate

1. **Cover still.** Static SVG tiles, both themes, 1440 × 900 and 390 × 844. **Stop and show me.**
2. **Four key frames** from the real shaders: P .28 plot, .46 cloth, .66 fingerprint, .82 opening into Boston, in both themes. **Stop and show me.** If the fingerprint does not read at a glance, or the cloth is not as rich as the current silk, fix that before animating anything.
3. **The full transition**, then a contact sheet and a film at normal speed.
4. **The section**, the inset and the handoff to Science.
5. **Polish, tests and documentation.**

## 10. Done means

**Looks**
- Someone who has not read this can name the fingerprint and the city.
- Any ridge can be followed by eye from P .66 to the final drawing.
- A frame from Beat 3 and one from Beat 4 look like opposite worlds. The frames between them contain no moment where one turned into the other.
- The five colored threads can be found in every beat from 2 to 7.

**Works**
- Stepping `P` by .001 shows no one-frame jump in either theme or size.
- Forward and backward captures match exactly.
- The last WebGL frame and the live section agree within 2 CSS px.
- The transition into Science matches its current captures from the point where the river takes over.
- Menu and body text keep at least 4.5:1 contrast over every frame.
- Before replacing anything, record the current opening's dropped frames and GPU time at 1440 × 900 @2 and at 390 × 844 @3 with 4× CPU slowdown. The new one must do no worse on the same machine in alternating runs.
- No console errors, and recovery from context loss, resize and theme switch mid-transition.

**Tests**
- New unit tests: JavaScript and GLSL versions of `H` agree; the critical points cancel at `A*`; the bead's path starts and ends where it should; ridge pairs cancel before the handoff; the ribbon solver converges everywhere; the trip-time formula is correct on both branches.
- Update `opening.test.mjs`, `opening_check.mjs`, `opening_fallback_check.mjs`, `opening_study.mjs`, `scene_check.mjs`, `loading_check.mjs` and `reel_check.mjs` for the new design. Do not weaken an assertion just to pass.
- Run the full suite, `build_pages.py --check` and `check_pages.py`.
- Say plainly what was not tested on a real phone, Safari or Firefox.
